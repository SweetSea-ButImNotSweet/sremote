import { actions, dom, ERROR_CODE, fail, instance, ok } from '@sremote/shared';
import { logger } from '../config.js';
import { NS, VERSION } from '../const.js';
import { t } from '../core/i18n.js';
import { GM, Storage } from '../core/storage.js';
import { normalizeOrigin } from '../core/utils.js';
import { createExportedApi } from './api.js';
import { registerMenuCommands } from './menu.js';
import { enqueuePendingCommand, trackCmd } from './queue.js';
import { setupTopMediaTracker } from './top-media.js';
import { createParentTransport } from './transport.js';

export function initParentController() {
  const currentOrigin = location.origin;
  const normOrigin = normalizeOrigin(currentOrigin);

  // Check if page blocked via Storage.permissions
  const isBlockedInStore = Storage.permissions.get(normOrigin, '*') === 0 || Storage.permissions.get('*', normOrigin) === 0;

  if (isBlockedInStore) {
    logger.log(
      `%c[SRemote] THIS PAGE IS BLOCKED PERMANENTLY!%c\nOrigin '${currentOrigin}' is in the permanent deny list. SRemote execution is aborted.\nUse the Tampermonkey menu to reset permissions if needed.`,
      'background: #ef4444; color: #ffffff; font-size: 24px; font-weight: 900; padding: 6px 12px; border-radius: 4px;',
      'color: #f87171; font-size: 13px; font-weight: bold;',
    );

    // Register emergency unlock/reset menu items
    try {
      if (GM.register) {
        GM.register(t('menuReset', { target: location.origin }), () => {
          Storage.permissions.remove(normOrigin);
          Storage.preferences.setBadgeHidden(normOrigin, false);
          alert(t('alertResetDone', { origin: currentOrigin }));
        });
        GM.register(t('menuClearAll'), () => {
          if (!confirm(t('confirmClearAll'))) return;
          Storage.clearAll();
          alert(t('alertClearDone'));
        });
      }
    } catch {}
    return;
  }

  logger.log(`%c[sremote v${VERSION}] Parent Controller Initialized`, 'background: #0f172a; color: #38bdf8; font-weight: bold; padding: 2px 6px;');

  // Sync log level from storage to logger if configured
  try {
    const storedLogLevel = Storage.preferences.getLogLevel();
    if (storedLogLevel !== null && storedLogLevel !== undefined && storedLogLevel !== '') {
      const parsedLevel = Number(storedLogLevel);
      if (!Number.isNaN(parsedLevel) && parsedLevel >= -1) {
        logger.setLevel(parsedLevel);
      }
    }
  } catch {}

  const instanceManager = instance.createManager();
  const { instances, assignedIframeIdMap, tagManager } = instanceManager;

  let hasInitiatedHello = false;

  // Wakeup: Đánh thức iframe (toàn bộ hoặc đích danh targetWindow)
  const triggerPendingWakeup = (targetWindow = null) => {
    hasInitiatedHello = true;
    try {
      transportManager.flushPendingSyns();
      transportManager.discover(targetWindow);
    } catch {}
  };

  // Setup Top DOM Media Tracker (video/audio on top window)
  const topMediaTracker = setupTopMediaTracker(instanceManager);

  function validateDomainAccess(providedKey = null) {
    const hostDomain = location.hostname || 'this_domain';
    const authConfig = Storage.auth.get(hostDomain);

    // 1. Persistent storage lock check
    if (authConfig.locked && authConfig.passkey) {
      const cleanKey = providedKey ? String(providedKey).trim() : null;
      return Boolean(cleanKey && cleanKey === authConfig.passkey);
    }

    // 2. Dynamic in-memory session lock check (via secure internal verification)
    if (instanceManager.isSessionLocked) {
      return instanceManager.verifySessionPasskey(providedKey);
    }

    return true;
  }

  // Register Menu Commands
  registerMenuCommands();

  function emitWhereIsInstanceIdError(cmd) {
    const msg = `[sremote] Multiple medias detected but no instanceId was specified for command '${cmd}'. Pass an instanceId or 'all'.`;
    logger.error(msg);
    const payload = { type: `${NS}whereIsInstanceID`, source: 'parent', command: cmd, message: msg };
    logger.log(`%c[SRemote:signal] Emit -> whereIsInstanceID (source: parent)`, 'color: #ef4444;', payload);
    window.postMessage(payload, '*');
  }

  async function executeTopMediaAction(mediaEl, action, value) {
    if (!mediaEl) {
      return fail(ERROR_CODE.NO_MEDIA_FOUND, 'No top-level media element found', { action });
    }
    const hasSource = dom.hasSource(mediaEl);
    const canonical = actions.resolve(action) || String(action || '');
    if (['play', 'seek', 'stop'].includes(canonical) && !hasSource) {
      return fail(ERROR_CODE.NO_MEDIA_FOUND, `Top DOM media has no source for '${canonical}'`, { action: canonical });
    }

    logger.scope('action').log(`Top DOM executing -> ${canonical}`, { action: canonical, value });
    try {
      return await actions.run(mediaEl, canonical, value, { instanceId: mediaEl.id || 'top-media', isProgrammatic: true, logger });
    } catch (e) {
      logger.warn(`[sremote] Error executing top media action '${canonical}':`, e);
      return fail(ERROR_CODE.COMMAND_FAILED, String(e?.message || e), { action: canonical });
    }
  }

  async function executeSingleTarget(canonical, value, targetId, target, cmdId = null) {
    // 1. FIRST PRIORITY: Direct execution on Top DOM Media Elements
    if (target?.isTopMedia && target.mediaElement) {
      const res = await executeTopMediaAction(target.mediaElement, canonical, value);
      return { ...res, instanceId: targetId, source: 'top-dom' };
    }

    // 1b. Hybrid Parent-First Fullscreen Orchestration for Cross-Origin Iframes
    if (canonical === 'enterFullscreen' || canonical === 'exitFullscreen' || canonical === 'fullscreen') {
      const iframeEl = target?.iframeEl || (targetId ? assignedIframeIdMap.get(targetId) : null);
      const shouldEnter =
        canonical === 'enterFullscreen' || (canonical === 'fullscreen' && (typeof value === 'boolean' ? value : !(typeof document !== 'undefined' && document.fullscreenElement)));

      if (shouldEnter && iframeEl) {
        try {
          dom.ensureFullscreenAllow(iframeEl);
          if (typeof iframeEl.requestFullscreen === 'function') {
            await iframeEl.requestFullscreen();
            if (target?.state) target.state = { ...target.state, fullscreen: true };
            return ok(true, { instanceId: targetId, source: 'parent-iframe-fullscreen', action: canonical });
          }
        } catch (err) {
          logger.debug('[sremote:fullscreen] Parent iframe.requestFullscreen failed, forwarding to iframe port:', err);
        }
      } else if (!shouldEnter && typeof document !== 'undefined' && (document.fullscreenElement || document.webkitFullscreenElement)) {
        try {
          if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
            await document.exitFullscreen();
          } else if (document.webkitFullscreenElement && typeof document.webkitExitFullscreen === 'function') {
            await document.webkitExitFullscreen();
          }
          if (target?.state) target.state = { ...target.state, fullscreen: false };
          return ok(true, { instanceId: targetId, source: 'parent-iframe-fullscreen', action: canonical });
        } catch {}
      }
    }

    if (target?.port) {
      return trackCmd(canonical, value, targetId, target.port, cmdId);
    }

    logger.log(`%c[SRemote:queue] Instance '${targetId || 'pending'}' is connecting or pending port. Queueing '${canonical}'...`, 'color: #f59e0b;');
    triggerPendingWakeup();
    return enqueuePendingCommand({ action: canonical, value, targetInstanceId: targetId, cmdId });
  }

  async function dispatchCommand(action, value, targetInput = null, key = null, cmdId = null) {
    const canonical = actions.resolve(action) || String(action || '');
    if (!validateDomainAccess(key)) {
      const errMsg = `[SRemote:auth] Blocked command '${canonical}'! Valid Passkey is required.`;
      logger.error(`%c${errMsg}`, 'color: #ef4444; font-weight: bold;');
      return Promise.resolve(fail(ERROR_CODE.AUTH_FAILED, `Access denied. Valid Passkey is required for command '${canonical}'`, { action: canonical, instanceId: targetInput }));
    }

    if (canonical && actions.resolve(action)) {
      const check = actions.validate(canonical, value);
      if (!check.ok) {
        return Promise.resolve(fail(check.code, check.message, { action: canonical, instanceId: targetInput }));
      }
    }

    if (targetInput === 'all') {
      if (instances.size === 0) {
        logger.log(`%c[SRemote:queue] No active instances yet. Queueing '${canonical}' for 'all'...`, 'color: #f59e0b;');
        triggerPendingWakeup();
        return enqueuePendingCommand({ action: canonical, value, targetInstanceId: null, cmdId });
      }
      const entries = Array.from(instances.entries());
      const results = await Promise.all(entries.map(([id, inst]) => executeSingleTarget(canonical, value, id, inst, cmdId)));
      const firstError = results.find(r => r?.ok === false);
      if (firstError && results.every(r => r?.ok === false)) return firstError;
      return ok(true, { instanceId: 'all', count: entries.length, action: canonical, results });
    }

    // No target specified
    if (!targetInput) {
      if (instances.size === 0) {
        logger.log(`%c[SRemote:queue] No active instances yet. Queueing '${canonical}'...`, 'color: #f59e0b;');
        triggerPendingWakeup();
        return enqueuePendingCommand({ action: canonical, value, targetInstanceId: null, cmdId });
      }
      if (instances.size === 1) {
        const onlyId = Array.from(instances.keys())[0];
        return executeSingleTarget(canonical, value, onlyId, instances.get(onlyId), cmdId);
      }
      emitWhereIsInstanceIdError(canonical);
      return Promise.resolve(
        fail(ERROR_CODE.WHERE_IS_INSTANCE_ID, `Multiple medias detected; target (tag, selector, element, or 'all') is required for command '${canonical}'`, { action: canonical }),
      );
    }

    // Resolve 1-N targets via TagManager (instanceId, tag, CSS selector, or DOM element)
    const resolvedIds = tagManager ? tagManager.resolve(targetInput) : [];

    if (resolvedIds.length === 1) {
      const targetId = resolvedIds[0];
      return executeSingleTarget(canonical, value, targetId, instances.get(targetId), cmdId);
    }

    if (resolvedIds.length > 1) {
      logger.scope('action').log(`(Userscript) Fan-out '${canonical}' to ${resolvedIds.length} targets`, { targetInput, resolvedIds });
      const results = await Promise.all(resolvedIds.map(id => executeSingleTarget(canonical, value, id, instances.get(id), cmdId)));
      const firstError = results.find(r => r?.ok === false);
      if (firstError && results.every(r => r?.ok === false)) return firstError;
      return ok(true, { count: resolvedIds.length, targets: resolvedIds, action: canonical, results });
    }

    // Target not found yet: if no instances are connected yet, queue with raw targetInput so flush can match later
    if (instances.size === 0) {
      logger.log(`%c[SRemote:queue] Target pending handshake. Queueing '${canonical}'...`, 'color: #f59e0b;');
      triggerPendingWakeup();
      return enqueuePendingCommand({ action: canonical, value, targetInstanceId: targetInput, cmdId });
    }

    logger.warn(`[sremote] Target '${String(targetInput)}' did not match any active media instance.`);
    return Promise.resolve(fail(ERROR_CODE.INSTANCE_NOT_FOUND, `Target '${String(targetInput)}' not found`, { instanceId: targetInput, action: canonical }));
  }

  // Initialize Clean Transport Manager (Handshake v5, MessagePort, Heartbeat & Grace Period)
  const transportManager = createParentTransport({ instanceManager, isHelloInitiated: () => hasInitiatedHello });

  // Initialize and Export window.sremote
  createExportedApi({
    instanceManager,
    dispatchCommand,
    validateDomainAccess,
    topMediaTracker,
    transportManager,
    onHelloInitiated: () => {
      hasInitiatedHello = true;
      try {
        transportManager.flushPendingSyns();
      } catch {}
    },
  });
}
