/**
 * Universal Action Engine for SRemote v5.
 * Consolidates media control execution for HTMLMediaElement, DOM elements, and Custom Adapters
 * powered by ACTION_REGISTRY and ACTION_MATRIX.
 */

import { ADAPTER_CLAIM_SYM } from '../constants.js';
import { hasMediaSource } from '../dom/dom-hunter.js';
import { setMediaDiagnostics, withCause, wrapAdapter } from '../events/index.js';
import { ERROR_CODE, fail, ok } from '../protocol/result.js';
import { ACTION_MATRIX } from './action-matrix.js';
import { ACTION_REGISTRY, getActionDef, resolveActionId } from './registry.js';

export { ACTION_MATRIX, ACTION_REGISTRY };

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
 * @returns {import('../public.d.ts').SRemoteActionResult}
 */
function validateAction(action, value) {
  const id = resolveActionId(action);
  if (!id) {
    return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${action}'`, { action: String(action || '') });
  }
  const def = getActionDef(id);
  const check = def.validate ? def.validate(value) : ok(value);
  return { ...check, action: id };
}

/**
 * Executes a canonical action on a target (HTMLMediaElement or Custom Adapter)
 * and always resolves to a strict ActionResult<T>.
 *
 * @param {HTMLMediaElement|Object} target
 * @param {import('../index.d.ts').SRemoteCommand} command
 * @param {Object|null} [logger=null]
 * @returns {Promise<{ ok: boolean, id: string|null, action?: string, data: any, error: { code: string, message: string } | null }>}
 */
async function runAction(target, command, logger = null) {
  const cmdId = command?.id ?? null;
  const action = command?.action;
  const value = command?.value;
  const instanceId = command?.target || 'unknown';
  const source = command?.source || 'programmatic';
  const id = command?.validated && command?.action ? command.action : resolveActionId(action);
  const meta = { id: cmdId, action: id || String(action || '') };
  const execOpts = { instanceId, source, logger };

  if (!target) {
    return fail(ERROR_CODE.NO_MEDIA_FOUND, `No media target found for action '${id || action}'`, meta);
  }

  const entry = id ? ACTION_MATRIX[id] : null;
  if (!id || !entry) {
    if (logger?.warn) {
      logger.warn(`[sremote:action] No handler registered for action '${action}' on target [${instanceId}]`);
    }
    return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${action}'`, meta);
  }

  if (!command?.validated) {
    const check = validateAction(id, value);
    if (!check.ok) {
      if (logger?.warn) {
        logger.warn(`[sremote:action] Invalid argument for '${id}' on [${instanceId}]: ${check.error.message}`);
      }
      return fail(check.error.code, check.error.message, meta);
    }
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
          execResult = await entry.executeAdapter(target, value, execOpts);
        } catch (err) {
          if (id === 'play' && err?.name === 'NotAllowedError') {
            setMediaDiagnostics(target, { autoplayBlocked: true, isBuffering: false });
            if (typeof target.emit === 'function') {
              try {
                target.emit('autoplay:blocked', { causedBy: source, error: ERROR_CODE.NOT_ALLOWED_ERROR, message: err?.message || 'Autoplay blocked by browser policy' });
              } catch {}
            }
            return fail(ERROR_CODE.NOT_ALLOWED_ERROR, err?.message || 'Autoplay blocked by browser policy', { ...meta, autoplayBlocked: true });
          }
          if (logger?.warn) logger.warn(`[sremote:action] Error executing '${id}' on adapter:`, err);
          return fail(ERROR_CODE.COMMAND_FAILED, String(err?.message || err), meta);
        }
      }

      if (!execResult.handled && execResult.error) {
        return fail(execResult.error, execResult.message || `Action '${id}' blocked`, {
          ...meta,
          ...(execResult.requiresUserGesture ? { requiresUserGesture: true } : {}),
          ...(execResult.autoplayBlocked ? { autoplayBlocked: true } : {}),
        });
      }

      // 2. Synthetic polyfill (if permitted)
      if (!execResult.handled && policy.allowPolyfill && entry.polyfill) {
        try {
          execResult = await entry.polyfill(target, value, execOpts);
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
          execResult = await entry.executeNative(target.mediaElement, value, execOpts);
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
        return fail(execResult.error || ERROR_CODE.UNSUPPORTED_ACTION, execResult.message || `Action '${id}' is not supported in ${modeLabel} mode`, meta);
      }

      // 5. Automatic canonical event emission (if permitted)
      if (policy.allowAutoEmit && typeof target.emit === 'function' && entry.eventsToEmit) {
        try {
          const emitted = entry.eventsToEmit(execResult, value);
          if (Array.isArray(emitted)) {
            for (const evItem of emitted) {
              const evName = evItem.event || evItem;
              const evPayload = evItem.payload || {};
              target.emit(evName, { causedBy: source, ...evPayload });
            }
          }
        } catch (err) {
          if (logger?.warn) logger.warn(`[sremote:action] Error auto-emitting events for '${id}':`, err);
        }
      }

      return ok(execResult.result ?? true, meta);
    }

    // Branch B: Native HTMLMediaElement execution
    if (entry.executeNative) {
      if (target?.nodeType === 1 && ACTION_REGISTRY[id]?.requiresSource && !hasMediaSource(target)) {
        return fail(ERROR_CODE.NO_MEDIA_SOURCE, `Media element has no source for action '${id}'`, meta);
      }
      try {
        const execResult = await entry.executeNative(target, value, execOpts);
        if (execResult && typeof execResult === 'object' && (execResult.autoplayBlocked || (!execResult.handled && execResult.error))) {
          return fail(execResult.error || ERROR_CODE.NOT_ALLOWED_ERROR, execResult.message || 'Autoplay blocked by browser policy', {
            ...meta,
            ...(execResult.autoplayBlocked ? { autoplayBlocked: true } : {}),
            ...(execResult.requiresUserGesture ? { requiresUserGesture: true } : {}),
          });
        }
        if (!execResult.handled) {
          if (logger?.warn) {
            logger.warn(`[sremote:action] Unsupported action '${id}' on native media element [${instanceId}]`);
          }
          return fail(ERROR_CODE.UNSUPPORTED_ACTION, `Action '${id}' is not supported on native media element`, meta);
        }
        return ok(execResult.result ?? true, meta);
      } catch (err) {
        if (logger?.warn) logger.warn(`[sremote:action] Error executing native '${id}':`, err);
        return fail(ERROR_CODE.COMMAND_FAILED, String(err?.message || err), meta);
      }
    }

    if (logger?.warn) {
      logger.warn(`[sremote:action] Unsupported action '${id}' on native media element [${instanceId}]`);
    }
    return fail(ERROR_CODE.UNSUPPORTED_ACTION, `Action '${id}' is not supported on native media element`, meta);
  };

  return withCause(instanceId, source, executeCore);
}

/**
 * Executes a canonical action via a MediaSession-like handler registry (navigator.mediaSession or MockMediaSession).
 *
 * @param {{ invoke?: Function, callActionHandler?: Function, playbackState?: string }} mediaSession
 * @param {string} action
 * @param {*} [value]
 * @returns {Promise<import('../protocol/result.js').SRemoteActionResult>}
 */
async function runMediaSession(mediaSession, action, value = undefined, options = {}) {
  const id = options?.validated && action ? action : resolveActionId(action);
  const entry = id ? ACTION_MATRIX[id] : null;
  if (!id || !entry) {
    return fail(ERROR_CODE.UNKNOWN_ACTION, `Unknown action '${action}'`, { action: String(action || '') });
  }
  if (!mediaSession) {
    return fail(ERROR_CODE.NO_MEDIA_FOUND, 'MediaSession is not available', { action: id });
  }

  let validatedValue = value;
  if (!options?.validated) {
    const check = validateAction(id, value);
    if (!check.ok) {
      return fail(check.error.code, check.error.message, { action: id });
    }
    validatedValue = check.data;
  }

  const invoke = (msAction, details) => {
    if (typeof mediaSession.invoke === 'function') return mediaSession.invoke(msAction, details);
    if (typeof mediaSession.callActionHandler === 'function') return mediaSession.callActionHandler(msAction, details);
    return false;
  };

  let msAction = typeof entry.mediaSessionAction === 'function' ? entry.mediaSessionAction(validatedValue) : entry.mediaSessionAction;
  let details;

  if (id === 'toggle') {
    msAction = mediaSession.playbackState === 'playing' ? 'pause' : 'play';
  } else if (id === 'seek') {
    const offset = Number(validatedValue) || 0;
    details = { seekOffset: Math.abs(offset) };
  } else if (id === 'seekTo') {
    details = { seekTime: Number(validatedValue) || 0 };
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
