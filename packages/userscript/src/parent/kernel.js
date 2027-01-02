import { InstanceManager } from '@sremote/shared/internal';
import { Storage } from '../core/storage.js';
import { createCommandDispatcher } from './dispatcher.js';
import { SessionManager } from './session.js';
import { setupTopMediaTracker } from './top-media.js';
import { createParentTransport } from './transport/index.js';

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
 * Parent host kernel managing lifecycle, auth, transport, and command dispatch.
 */
export class ParentKernel {
  #state = 'standby';
  #topMediaTracker = null;
  #teardownCallbacks = new Set();

  constructor(options = {}) {
    this.instanceManager = options.instanceManager || new InstanceManager();
    this.sessionManager = options.sessionManager || new SessionManager();
    this.validateDomainAccess = options.validateDomainAccess || createAccessValidator(this.sessionManager);
    this.transportManager = createParentTransport({ instanceManager: this.instanceManager, isHelloInitiated: () => this.#state === 'active' });
    this.dispatchCommand = createCommandDispatcher({
      instanceManager: this.instanceManager,
      validateDomainAccess: this.validateDomainAccess,
      triggerPendingWakeup: targetWindow => this.activate({ target: targetWindow }),
    });
  }

  get state() {
    return this.#state;
  }

  #ensureTopMediaTracker() {
    if (!this.#topMediaTracker) {
      this.#topMediaTracker = setupTopMediaTracker(this.instanceManager);
    }
    return this.#topMediaTracker;
  }

  activate(activateOptions = {}) {
    if (this.#state === 'destroyed') return false;
    this.#state = 'active';

    const { target = null, trackParent } = activateOptions;
    if (trackParent === true) {
      this.#ensureTopMediaTracker().start();
    } else if (trackParent === false && this.#topMediaTracker) {
      this.#topMediaTracker.stop();
    }

    this.transportManager.flushPendingSyns();
    this.transportManager.discover(target);
    return true;
  }

  onDestroy(callback) {
    if (typeof callback === 'function') {
      this.#teardownCallbacks.add(callback);
    }
    return () => this.#teardownCallbacks.delete(callback);
  }

  destroy() {
    if (this.#state === 'destroyed') return;
    this.#state = 'destroyed';

    for (const callback of this.#teardownCallbacks) {
      try {
        callback();
      } catch {}
    }
    this.#teardownCallbacks.clear();

    this.transportManager?.destroy?.();
    this.#topMediaTracker?.destroy?.();
    this.instanceManager?.destroy?.();
    this.instanceManager?.eventBus?.destroy?.();
  }
}
