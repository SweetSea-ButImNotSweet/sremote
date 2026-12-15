import { VERSION, NS, ENABLE_DEBUG_API } from '../const.js';
import { logger } from '../config.js';
import { Storage, GM } from '../core/storage.js';
import { normalizeOrigin } from '../core/utils.js';
import { t } from '../core/i18n.js';
import { registerMenuCommands } from './menu.js';
import { pendingCommandQueue, trackCmd } from './queue.js';
import { createExportedApi } from './api.js';
import { createParentTransport } from './transport.js';
import { setupTopMediaTracker } from './top-media.js';
import { actions, dom, instance, packet, ERROR_CODE, ok, fail } from '@sremote/shared';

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
  const { instances, assignedIframeIdMap, iframeToAssignedIdMap, isMultiModeActive, getLatestActiveInstanceId, broadcastToPorts } = instanceManager;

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
    if (ENABLE_DEBUG_API && providedKey === '__DEBUG_BYPASS__') return true;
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

  async function dispatchCommand(action, value, targetInstanceId = null, key = null) {
    const canonical = actions.resolve(action) || String(action || '');
    if (!validateDomainAccess(key)) {
      const errMsg = `[SRemote:auth] Blocked command '${canonical}'! Valid Passkey is required.`;
      logger.error(`%c${errMsg}`, 'color: #ef4444; font-weight: bold;');
      return Promise.resolve(
        fail(ERROR_CODE.AUTH_FAILED, `Access denied. Valid Passkey is required for command '${canonical}'`, {
          action: canonical,
          instanceId: targetInstanceId,
        }),
      );
    }

    if (canonical && actions.resolve(action)) {
      const check = actions.validate(canonical, value);
      if (!check.ok) {
        return Promise.resolve(fail(check.code, check.message, { action: canonical, instanceId: targetInstanceId }));
      }
    }

    let targetId = typeof targetInstanceId === 'string' ? targetInstanceId : null;
    if (!targetId && targetInstanceId && typeof targetInstanceId === 'object') {
      const mappedId = iframeToAssignedIdMap.get(targetInstanceId) || targetInstanceId.getAttribute?.('data-sremote-id') || targetInstanceId.id || null;
      if (mappedId) targetId = mappedId;
    }
    if (!targetId) targetId = getLatestActiveInstanceId();

    let target = targetId ? instances.get(targetId) : null;

    // Smart fallback if target was not found by targetId:
    if (!target && targetInstanceId) {
      // 1. If targetInstanceId is a DOM Element (iframe or media node)
      if (typeof targetInstanceId === 'object' && targetInstanceId !== null) {
        const liveId = iframeToAssignedIdMap.get(targetInstanceId) || targetInstanceId.getAttribute?.('data-sremote-id') || targetInstanceId.id;
        if (liveId && instances.has(liveId)) {
          targetId = liveId;
          target = instances.get(liveId);
          logger.scope('action').log(`Smart-routed command '${action}' from element -> live id '${liveId}'`);
        }
      }
      // 2. Check if the targetInstanceId string was associated with an iframe element
      if (!target && typeof targetInstanceId === 'string') {
        const mappedIframe = assignedIframeIdMap.get(targetInstanceId);
        if (mappedIframe) {
          const liveId = iframeToAssignedIdMap.get(mappedIframe);
          if (liveId && instances.has(liveId)) {
            targetId = liveId;
            target = instances.get(liveId);
            logger.scope('action').log(`Smart-routed command '${action}' from stale id '${targetInstanceId}' -> live id '${liveId}'`);
          }
        }
        // Check if string is a DOM selector (e.g. #player, iframe.video)
        if (!target && typeof document !== 'undefined') {
          try {
            const foundEl = document.querySelector(targetInstanceId);
            if (foundEl) {
              const liveId = iframeToAssignedIdMap.get(foundEl) || foundEl.getAttribute?.('data-sremote-id') || foundEl.id;
              if (liveId && instances.has(liveId)) {
                targetId = liveId;
                target = instances.get(liveId);
                logger.scope('action').log(`Smart-routed command '${action}' from selector '${targetInstanceId}' -> live id '${liveId}'`);
              }
            }
          } catch {}
        }
      }
      // 3. In single-mode or if exactly 1 instance is registered, route to the only active instance
      if (!target && (!isMultiModeActive() || instances.size === 1)) {
        const onlyId = Array.from(instances.keys())[0];
        if (onlyId && instances.has(onlyId)) {
          targetId = onlyId;
          target = instances.get(onlyId);
          logger.scope('action').log(`Single-mode smart-routed command '${action}' from '${targetInstanceId}' -> active '${onlyId}'`);
        }
      }
    }

    if (!target && !targetInstanceId && !isMultiModeActive() && instances.size === 1) {
      targetId = Array.from(instances.keys())[0];
      target = instances.get(targetId);
    }

    logger.scope('action').log(`(Userscript) Dispatching -> ${action}`, { action, value, targetInstanceId: targetId || targetInstanceId || 'auto' });

    // 1. FIRST PRIORITY: Direct execution on Top DOM Media Elements
    if (target?.isTopMedia && target.mediaElement) {
      const res = await executeTopMediaAction(target.mediaElement, canonical, value);
      return { ...res, instanceId: targetId, source: 'top-dom' };
    }

    // 1b. Hybrid Parent-First Fullscreen Orchestration for Cross-Origin Iframes
    if (canonical === 'enterFullscreen' || canonical === 'exitFullscreen' || canonical === 'fullscreen') {
      const iframeEl = target?.iframeEl || (targetId ? assignedIframeIdMap.get(targetId) : null);
      const shouldEnter =
        canonical === 'enterFullscreen' ||
        (canonical === 'fullscreen' && (typeof value === 'boolean' ? value : !(typeof document !== 'undefined' && document.fullscreenElement)));

      if (shouldEnter && iframeEl) {
        try {
          if (!iframeEl.hasAttribute('allowfullscreen')) iframeEl.setAttribute('allowfullscreen', '');
          const curAllow = iframeEl.getAttribute('allow') || '';
          const tokens = curAllow
            .split(';')
            .map(s => s.trim())
            .filter(Boolean);
          if (!tokens.some(t => t === 'fullscreen' || t.startsWith('fullscreen '))) {
            tokens.push('fullscreen');
            iframeEl.setAttribute('allow', tokens.join('; '));
          }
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

    const multi = isMultiModeActive();
    if (multi && instances.size > 1 && !targetInstanceId) {
      emitWhereIsInstanceIdError(canonical);
      return Promise.resolve(fail(ERROR_CODE.WHERE_IS_INSTANCE_ID, `Multiple medias detected; instanceId is required for command '${canonical}'`, { action: canonical }));
    }

    if (targetInstanceId === 'all') {
      const allCmd = packet.cmd(canonical, value, { source: 'parent', instanceId: 'all' });
      broadcastToPorts(allCmd);
      for (const item of instances.values()) {
        if (item.isTopMedia && item.mediaElement) {
          executeTopMediaAction(item.mediaElement, canonical, value);
        }
      }
      return Promise.resolve(ok(true, { instanceId: 'all', action: canonical }));
    }

    const isAssignedPending = targetId && (assignedIframeIdMap.has(targetId) || target?.status === 'connecting');

    if (target?.port) {
      return trackCmd(canonical, value, targetId, target.port, target.iframeEl || assignedIframeIdMap.get(targetId));
    }

    if (targetInstanceId && !target && !isAssignedPending) {
      logger.warn(`[sremote] Target instance '${targetInstanceId}' does not exist.`);
      return Promise.resolve(fail(ERROR_CODE.INSTANCE_NOT_FOUND, `Instance '${targetInstanceId}' not found`, { instanceId: targetInstanceId, action: canonical }));
    }

    logger.log(`%c[SRemote:queue] Instance '${targetId || 'pending'}' is connecting or pending port. Queueing '${canonical}'...`, 'color: #f59e0b;');
    triggerPendingWakeup();
    return new Promise(resolve => {
      pendingCommandQueue.push({ action: canonical, value, targetInstanceId: targetId, timestamp: Date.now(), resolve });
    });
  }

  // Initialize Clean Transport Manager (Handshake v4, MessagePort, Heartbeat & Grace Period)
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
