/**
 * Universal Action Engine for SRemote v5.
 * Consolidates media control execution for HTMLMediaElement, DOM elements, and Custom Adapters
 * powered by ACTION_REGISTRY and ACTION_MATRIX.
 */

import { ADAPTER_CLAIM_SYM, resolveMediaElement } from '../dom/dom-hunter.js';
import { runInActionScope, setMediaDiagnostics, wrapAdapter } from '../events/index.js';
import { ERROR_CODE, fail, ok } from '../protocol/result.js';
import { ACTION_MATRIX } from './action-matrix.js';
import { ACTION_REGISTRY, getActionDef, resolveActionId } from './registry.js';

export { ACTION_MATRIX, ACTION_REGISTRY, resolveMediaElement };

function isAdapter(target) {
  return Boolean(
    target &&
      (typeof target.getState === 'function' ||
        typeof target.useAdapter === 'function' ||
        target[ADAPTER_CLAIM_SYM] ||
        target.source === 'adapter' ||
        target.isAdapter === true ||
        target.capabilities?.hasAdapter ||
        (!target.tagName && typeof target.play === 'function' && typeof target.pause === 'function')),
  );
}

function getPolicy(target) {
  if (!target || typeof target !== 'object') {
    return { isRaw: false, allowPolyfill: true, allowAutoEmit: true, allowDomFallback: true };
  }

  const isRaw = target.mode === 'raw';
  const userInterventions = target.interventions || {};

  return {
    isRaw,
    allowPolyfill: !isRaw && userInterventions.polyfill !== false,
    allowAutoEmit: !isRaw && userInterventions.autoEmit !== false,
    allowDomFallback: !isRaw && userInterventions.domFallback !== false,
  };
}

/**
 * Checks if a target supports a specific action under its current intervention policy.
 * Data-driven from ACTION_REGISTRY.
 *
 * @param {any} target
 * @param {string} action
 * @returns {boolean}
 */
function canRun(target, action) {
  if (!target) return false;
  const id = resolveActionId(action);
  if (!id) return false;
  const def = ACTION_REGISTRY[id];
  const entry = ACTION_MATRIX[id];
  if (!def || !entry) return false;

  if (!isAdapter(target)) {
    return Boolean(entry.executeNative);
  }

  const policy = getPolicy(target);

  // 1. Direct adapter method match
  if (def.adapterMethods.some(method => typeof target[method] === 'function')) {
    return true;
  }

  // 2. Polyfill requirement match (every AND-group has at least one matching method)
  if (policy.allowPolyfill && entry.polyfill && def.polyfillRequires.length > 0) {
    const satisfied = def.polyfillRequires.every(group => group.some(method => typeof target[method] === 'function'));
    if (satisfied) return true;
  }

  // 3. Attached DOM element fallback
  if (policy.allowDomFallback && target.mediaElement && entry.executeNative) {
    return true;
  }

  return false;
}

/**
 * Validates action arguments against ACTION_REGISTRY rules.
 *
 * @param {string} action
 * @param {*} value
 * @returns {{ ok: boolean, id?: string, value?: *, code?: string, message?: string }}
 */
function validateAction(action, value) {
  const id = resolveActionId(action);
  if (!id) {
    return { ok: false, code: ERROR_CODE.UNKNOWN_ACTION, message: `Unknown action '${action}'` };
  }
  const def = getActionDef(id);
  const check = def.validate ? def.validate(value) : { ok: true, value };
  return check.ok ? { ok: true, id, value: check.value } : { ok: false, id, code: check.code, message: check.message };
}

/**
 * Executes a canonical action on a target (HTMLMediaElement or Custom Adapter)
 * and always resolves to a strict ActionResult<T>.
 *
 * @param {HTMLMediaElement|Object} target
 * @param {string} action
 * @param {*} [value]
 * @param {Object} [options={}]
 * @returns {Promise<{ ok: boolean, action?: string, data: any, error: { code: string, message: string } | null }>}
 */
async function runAction(target, action, value = undefined, options = {}) {
  const { isPureGet = false, cmdId = null, isProgrammatic = true, instanceId = 'unknown', logger = null } = options;
  const id = resolveActionId(action);

  if (!target) {
    return fail(ERROR_CODE.NO_MEDIA_FOUND, `No media target found for action '${id || action}'`, { action: id || String(action || '') });
  }

  const entry = id ? ACTION_MATRIX[id] : null;
  if (!id || !entry) {
    if (logger?.warn) {
      logger.warn(`[sremote:action] No handler registered for action '${action}' on target [${instanceId}]`);
    }
    return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${action}'`, { action: String(action || '') });
  }

  const check = validateAction(id, value);
  if (!check.ok) {
    if (logger?.warn) {
      logger.warn(`[sremote:action] Invalid argument for '${id}' on [${instanceId}]: ${check.message}`);
    }
    return fail(check.code, check.message, { action: id });
  }

  const isAdp = isAdapter(target);

  const executeCore = async () => {
    if (logger?.debug) {
      logger.debug(`[ActionEngine] Executing '${id}' on ${isAdp ? 'Adapter' : target.tagName || 'Object'}`, { value, instanceId, cmdId });
    }

    // Branch A: Custom Adapter execution
    if (isAdp) {
      const policy = getPolicy(target);
      let execResult = { handled: false };

      // 1. Direct adapter execution
      if (entry.executeAdapter) {
        try {
          execResult = await entry.executeAdapter(target, value, options);
        } catch (err) {
          if (id === 'play' && err?.name === 'NotAllowedError') {
            setMediaDiagnostics(target, { autoplayBlocked: true, isBuffering: false });
            if (typeof target.emit === 'function') {
              try {
                target.emit('autoplay:blocked', {
                  isProgrammatic: true,
                  error: ERROR_CODE.NOT_ALLOWED_ERROR,
                  message: err?.message || 'Autoplay blocked by browser policy',
                });
              } catch {}
            }
            return fail(ERROR_CODE.NOT_ALLOWED_ERROR, err?.message || 'Autoplay blocked by browser policy', { action: id, autoplayBlocked: true });
          }
          if (logger?.warn) logger.warn(`[sremote:action] Error executing '${id}' on adapter:`, err);
          return fail(ERROR_CODE.COMMAND_FAILED, String(err?.message || err), { action: id });
        }
      }

      if (!execResult.handled && execResult.error) {
        return fail(execResult.error, execResult.message || `Action '${id}' blocked`, {
          action: id,
          ...(execResult.requiresUserGesture ? { requiresUserGesture: true } : {}),
          ...(execResult.autoplayBlocked ? { autoplayBlocked: true } : {}),
        });
      }

      // 2. Synthetic polyfill (if permitted)
      if (!execResult.handled && policy.allowPolyfill && entry.polyfill) {
        try {
          execResult = await entry.polyfill(target, value, options);
          if (execResult.handled && logger?.debug) {
            logger.debug(`[sremote:action] Polyfilled '${id}' on adapter [${target.name || instanceId}]`);
          }
        } catch (err) {
          if (logger?.warn) logger.warn(`[sremote:action] Error polyfilling '${id}':`, err);
        }
      }

      // 3. Attached DOM element fallback (if permitted)
      if (!execResult.handled && policy.allowDomFallback && target.mediaElement && entry.executeNative) {
        try {
          execResult = await entry.executeNative(target.mediaElement, value, options);
          if (execResult.handled && logger?.debug) {
            logger.debug(`[sremote:action] Fallback '${id}' to attached mediaElement on adapter [${target.name || instanceId}]`);
          }
        } catch (err) {
          if (logger?.warn) logger.warn(`[sremote:action] Error executing native fallback for '${id}':`, err);
        }
      }

      // 4. Unsupported action handling
      if (!execResult.handled) {
        const modeLabel = target.mode || 'managed';
        if (logger?.warn) {
          logger.warn(`[sremote:action] Unsupported action '${id}' on Adapter [${target.name || instanceId}] (mode: ${modeLabel}, polyfill: ${policy.allowPolyfill})`);
        }
        return fail(execResult.error || ERROR_CODE.UNSUPPORTED_ACTION, execResult.message || `Action '${id}' is not supported in ${modeLabel} mode`, { action: id });
      }

      // 5. Automatic canonical event emission (if permitted)
      if (policy.allowAutoEmit && !isPureGet && typeof target.emit === 'function' && entry.eventsToEmit) {
        try {
          const emitted = entry.eventsToEmit(execResult, value);
          if (Array.isArray(emitted)) {
            for (const evItem of emitted) {
              const evName = evItem.event || evItem;
              const evPayload = evItem.payload || {};
              target.emit(evName, { isProgrammatic: true, ...(cmdId ? { causedBy: cmdId } : {}), ...evPayload });
            }
          }
        } catch (err) {
          if (logger?.warn) logger.warn(`[sremote:action] Error auto-emitting events for '${id}':`, err);
        }
      }

      return ok(execResult.result ?? true, { action: id });
    }

    // Branch B: Native HTMLMediaElement execution
    if (entry.executeNative) {
      try {
        const execResult = await entry.executeNative(target, value, options);
        if (execResult && typeof execResult === 'object' && (execResult.autoplayBlocked || (!execResult.handled && execResult.error))) {
          return fail(execResult.error || ERROR_CODE.NOT_ALLOWED_ERROR, execResult.message || 'Autoplay blocked by browser policy', {
            action: id,
            ...(execResult.autoplayBlocked ? { autoplayBlocked: true } : {}),
            ...(execResult.requiresUserGesture ? { requiresUserGesture: true } : {}),
          });
        }
        if (!execResult.handled) {
          if (logger?.warn) {
            logger.warn(`[sremote:action] Unsupported action '${id}' on native media element [${instanceId}]`);
          }
          return fail(ERROR_CODE.UNSUPPORTED_ACTION, `Action '${id}' is not supported on native media element`, { action: id });
        }
        return ok(execResult.result ?? true, { action: id });
      } catch (err) {
        if (logger?.warn) logger.warn(`[sremote:action] Error executing native '${id}':`, err);
        return fail(ERROR_CODE.COMMAND_FAILED, String(err?.message || err), { action: id });
      }
    }

    if (logger?.warn) {
      logger.warn(`[sremote:action] Unsupported action '${id}' on native media element [${instanceId}]`);
    }
    return fail(ERROR_CODE.UNSUPPORTED_ACTION, `Action '${id}' is not supported on native media element`, { action: id });
  };

  if (!isPureGet && isProgrammatic) {
    return runInActionScope(id, value, { cmdId, instanceId }, executeCore);
  }

  return executeCore();
}

/**
 * Executes a canonical action via a MediaSession-like handler registry (navigator.mediaSession or MockMediaSession).
 *
 * @param {{ invoke?: Function, callActionHandler?: Function, playbackState?: string }} mediaSession
 * @param {string} action
 * @param {*} [value]
 * @returns {Promise<import('../protocol/result.js').SRemoteActionResult>}
 */
async function runMediaSession(mediaSession, action, value = undefined) {
  const id = resolveActionId(action);
  const entry = id ? ACTION_MATRIX[id] : null;
  if (!id || !entry) {
    return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${action}'`, { action: String(action || '') });
  }
  if (!mediaSession) {
    return fail(ERROR_CODE.NO_MEDIA_FOUND, 'MediaSession is not available', { action: id });
  }

  const check = validateAction(id, value);
  if (!check.ok) {
    return fail(check.code, check.message, { action: id });
  }

  const invoke = (msAction, details) => {
    if (typeof mediaSession.invoke === 'function') return mediaSession.invoke(msAction, details);
    if (typeof mediaSession.callActionHandler === 'function') return mediaSession.callActionHandler(msAction, details);
    return false;
  };

  let msAction = entry.mediaSessionAction;
  let details;

  if (id === 'toggle') {
    msAction = mediaSession.playbackState === 'playing' ? 'pause' : 'play';
  } else if (id === 'seek') {
    const offset = Number(check.value) || 0;
    msAction = offset < 0 ? 'seekbackward' : 'seekforward';
    details = { seekOffset: Math.abs(offset) };
  } else if (id === 'seekTo') {
    details = { seekTime: Number(check.value) || 0 };
  }

  if (!msAction) {
    return fail(ERROR_CODE.UNSUPPORTED_ACTION, `MediaSession does not support action '${id}'`, { action: id });
  }

  try {
    const handled = await invoke(msAction, details);
    if (handled === false) {
      return fail(ERROR_CODE.UNSUPPORTED_ACTION, `MediaSession has no handler for '${msAction}'`, { action: id, msAction });
    }
    return ok(true, { action: id, msAction });
  } catch (err) {
    return fail(ERROR_CODE.COMMAND_FAILED, String(err?.message || err), { action: id, msAction });
  }
}

/**
 * Unified actions namespace.
 */
export const actions = { run: runAction, runMediaSession, can: canRun, resolve: resolveActionId, validate: validateAction, wrapAdapter };
