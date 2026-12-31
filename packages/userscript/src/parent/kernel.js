import { instance } from '@sremote/shared/internal';
import { logger } from '../config.js';
import { Storage } from '../core/storage.js';
import { createCommandDispatcher } from './dispatch.js';
import { setupTopMediaTracker } from './top-media.js';
import { createParentTransport } from './transport.js';

function createAccessValidator(instanceManager) {
  return function validateDomainAccess(providedKey = null) {
    const hostDomain = location.hostname || 'this_domain';
    const authConfig = Storage.auth.get(hostDomain);

    if (authConfig.locked && authConfig.passkey) {
      const cleanKey = providedKey ? String(providedKey).trim() : null;
      return Boolean(cleanKey && cleanKey === authConfig.passkey);
    }

    if (instanceManager.isSessionLocked) {
      return instanceManager.verifySessionPasskey(providedKey);
    }

    return true;
  };
}

/**
 * Creates the parent host kernel managing lifecycle, auth, transport, and command dispatch.
 */
export function createParentKernel(options = {}) {
  const instanceManager = options.instanceManager || instance.createManager();
  const validateDomainAccess = options.validateDomainAccess || createAccessValidator(instanceManager);
  const teardownCallbacks = new Set();

  let state = 'standby';
  let topMediaTracker = null;

  const ensureTopMediaTracker = () => {
    if (!topMediaTracker) {
      topMediaTracker = setupTopMediaTracker(instanceManager);
    }
    return topMediaTracker;
  };

  const transportManager = createParentTransport({ instanceManager, isHelloInitiated: () => state === 'active' });

  const activate = (activateOptions = {}) => {
    if (state === 'destroyed') return false;
    state = 'active';

    const { target = null, css = null, treatAlmostEndAsEnd = null, trackParent } = activateOptions;
    if (trackParent === true) {
      ensureTopMediaTracker().start();
    } else if (trackParent === false && topMediaTracker) {
      topMediaTracker.stop();
    }

    transportManager.updateHandshakeConfig({ css, treatAlmostEndAsEnd });
    transportManager.flushPendingSyns();
    transportManager.discover(target);
    return true;
  };

  const dispatchCommand = createCommandDispatcher({ instanceManager, validateDomainAccess, triggerPendingWakeup: targetWindow => activate({ target: targetWindow }) });

  const onDestroy = callback => {
    if (typeof callback === 'function') {
      teardownCallbacks.add(callback);
    }
    return () => teardownCallbacks.delete(callback);
  };

  const destroy = () => {
    if (state === 'destroyed') return;
    state = 'destroyed';

    for (const callback of teardownCallbacks) {
      try {
        callback();
      } catch {}
    }
    teardownCallbacks.clear();

    transportManager?.destroy?.();
    topMediaTracker?.destroy?.();
    instanceManager?.eventBus?.destroy?.();
  };

  return {
    get state() {
      return state;
    },
    instanceManager,
    transportManager,
    validateDomainAccess,
    activate,
    dispatchCommand,
    onDestroy,
    destroy,
  };
}
