import { InstanceManager } from '@sremote/shared/internal';
import { Storage } from '../core/storage.js';
import { createCommandDispatcher } from './dispatch.js';
import { SessionManager } from './session.js';
import { setupTopMediaTracker } from './top-media.js';
import { createParentTransport } from './transport.js';

function createAccessValidator(sessionManager) {
  return function validateDomainAccess(providedKey = null) {
    const hostDomain = location.hostname || 'this_domain';
    const authConfig = Storage.auth.get(hostDomain);

    if (authConfig.locked && authConfig.passkey) {
      const cleanKey = providedKey ? String(providedKey).trim() : null;
      return Boolean(cleanKey && cleanKey === authConfig.passkey);
    }

    if (sessionManager.isLocked) {
      return sessionManager.verifyPasskey(providedKey);
    }

    return true;
  };
}

/**
 * Creates the parent host kernel managing lifecycle, auth, transport, and command dispatch.
 */
export function createParentKernel(options = {}) {
  const instanceManager = options.instanceManager || new InstanceManager();
  const sessionManager = options.sessionManager || new SessionManager();
  const validateDomainAccess = options.validateDomainAccess || createAccessValidator(sessionManager);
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

    const { target = null, trackParent } = activateOptions;
    if (trackParent === true) {
      ensureTopMediaTracker().start();
    } else if (trackParent === false && topMediaTracker) {
      topMediaTracker.stop();
    }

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
    sessionManager,
    transportManager,
    validateDomainAccess,
    activate,
    dispatchCommand,
    onDestroy,
    destroy,
  };
}
