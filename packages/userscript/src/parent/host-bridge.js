import { CONTROL_ACTIONS, ERROR_CODE, fail, HOST_BRIDGE_KEY, HOST_EVENTS, isActionResult, ok, packet } from '@sremote/shared/public';
import { resolveTarget } from '@sremote/shared/internal';

function resolveIframeElement(instanceManager, target) {
  const resolved = resolveTarget(target, { instanceManager, scanDOM: false });
  const key = resolved?.targetKey ? instanceManager.resolve(resolved.targetKey) : null;
  if (!key) return null;
  const entry = instanceManager.instances.get(key);
  const element = entry?.element || entry?.iframeEl;
  if (element?.isConnected) return element;
  return null;
}

function sendWindowMessage({ instanceManager, logger, payload, targetId }) {
  const resolved = targetId ? resolveTarget(targetId, { instanceManager, scanDOM: false }) : null;
  const resolvedKey = resolved?.targetKey ? instanceManager.resolve(resolved.targetKey) : instanceManager.getLatestActiveKey();
  const message = payload?.message;
  const targetOrigin = typeof payload?.targetOrigin === 'string' ? payload.targetOrigin : '*';
  const fromSource = String(payload?.from || 'parent').toLowerCase();

  if (fromSource === 'parent') {
    const iframeElement = resolveIframeElement(instanceManager, resolvedKey);
    if (iframeElement?.contentWindow && typeof iframeElement.contentWindow.postMessage === 'function') {
      try {
        iframeElement.contentWindow.postMessage(message, targetOrigin);
        return ok(true, { target: iframeElement, channel: 'window.postMessage' });
      } catch (error) {
        logger.scope('rpc').warn('Error posting message from parent to iframe window:', error);
        return fail(ERROR_CODE.COMMAND_FAILED, String(error?.message || error), { target: iframeElement });
      }
    }
  }

  const target = resolvedKey ? instanceManager.instances.get(resolvedKey) : null;
  if (!target?.port) {
    logger.scope('rpc').warn('Cannot post message: No active connection for target');
    return fail(ERROR_CODE.DISCONNECTED, 'No active connection for target');
  }

  try {
    target.port.postMessage(packet.control(CONTROL_ACTIONS.BRIDGE_POST, { payload: message, targetOrigin }, target.channelToken || null));
    return ok(true, { target: target.target, channel: 'messagePort' });
  } catch (error) {
    logger.scope('rpc').warn('Error in postWindowMessage via MessagePort bridge:', error);
    return fail(ERROR_CODE.COMMAND_FAILED, String(error?.message || error), { target: target.target });
  }
}

function createMethodRegistry({ kernel, logger }) {
  const { instanceManager, sessionManager, transportManager } = kernel;

  return new Map([
    ['instances.list', { requiresAuth: true, handler: () => ok(instanceManager.list()) }],
    [
      'instances.remove',
      {
        requiresAuth: true,
        handler: ({ targetId }) => {
          if (!targetId) return ok(false);
          if (typeof transportManager?.terminateInstance === 'function') {
            transportManager.terminateInstance(targetId, 'eager_destroy');
            return ok(true);
          }
          if (typeof instanceManager.removeInstance === 'function') {
            instanceManager.removeInstance(targetId, 'eager_destroy');
            return ok(true);
          }
          return ok(false);
        },
      },
    ],
    [
      'lifecycle.hello',
      {
        requiresAuth: true,
        handler: ({ payload }) => {
          const options = payload && typeof payload === 'object' ? payload : {};
          const activated = kernel.activate({ target: options.target || null, trackParent: typeof options.trackParent === 'boolean' ? options.trackParent : undefined });
          logger.scope('hello').log('Parent initiated hello discovery ->', { hasTarget: Boolean(options.target) });
          return ok(activated);
        },
      },
    ],
    [
      'lifecycle.lock',
      {
        requiresAuth: false,
        handler: ({ passkey }) => {
          sessionManager?.lock(passkey);
          logger.scope('lock').log('SRemote is now session-locked for this page', { hasKey: Boolean(passkey) });
          return ok(true);
        },
      },
    ],
    ['window.postMessage', { requiresAuth: true, handler: ({ payload, targetId }) => sendWindowMessage({ instanceManager, logger, payload, targetId }) }],
  ]);
}

/**
 * Creates the minimal 3-method async HostBridge contract ({ getCapabilities, invoke, subscribe }) for SDK clients.
 */
export function createHostBridge({ kernel, logger, version }) {
  const registry = createMethodRegistry({ kernel, logger });

  const getCapabilities = () => ({ host: 'userscript', version, logLevel: logger.level });

  const invoke = async (method, payload = null, context = {}) => {
    const methodName = String(method || '');
    const targetId = context?.targetId ?? null;
    const passkey = context?.passkey ?? null;
    const commandId = context?.commandId ?? context?.cmdId ?? null;

    const entry = registry.get(methodName);
    if (!entry) {
      return kernel.dispatchCommand(methodName, payload, targetId, passkey, commandId, { all: Boolean(context?.all) });
    }

    if (entry.requiresAuth && !kernel.validateDomainAccess(passkey)) {
      logger.scope('auth').error(`Blocked '${methodName}'! Valid Passkey is required.`);
      return fail(ERROR_CODE.AUTH_FAILED, `Access denied. Valid Passkey is required for '${methodName}'`, { method: methodName, instanceId: targetId });
    }

    try {
      const result = await entry.handler({ payload, targetId, passkey, commandId, context });
      return isActionResult(result) ? result : ok(result);
    } catch (error) {
      return fail(ERROR_CODE.COMMAND_FAILED, String(error?.message || error), { method: methodName, instanceId: targetId });
    }
  };

  const subscribe = (event, handler, options = {}) => {
    const passkey = typeof options === 'object' && options !== null ? options.key : options;
    if (!kernel.validateDomainAccess(passkey)) {
      logger.scope('auth').error('Blocked subscribe()! Valid Passkey is required.');
      return () => {};
    }
    return kernel.instanceManager.on(event, handler, options);
  };

  return Object.freeze({ getCapabilities, invoke, subscribe });
}

function defineNonEnumerableHost(target, bridge) {
  if (!target || typeof target !== 'object') return false;
  try {
    Object.defineProperty(target, HOST_BRIDGE_KEY, { value: bridge, enumerable: false, configurable: true, writable: false });
    return true;
  } catch {
    return false;
  }
}

function removeNonEnumerableHost(target) {
  if (!target || typeof target !== 'object') return;
  try {
    if (HOST_BRIDGE_KEY in target) {
      delete target[HOST_BRIDGE_KEY];
    }
  } catch {}
}

/**
 * Exports the HostBridge onto the page global and manages the ready/ping discovery handshake.
 */
export function exportUserscriptHostBridge(bridge, { version, logger }) {
  const fallbackWindow = typeof window !== 'undefined' ? window : globalThis;
  const targetWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : fallbackWindow;

  defineNonEnumerableHost(targetWindow, bridge);
  if (typeof globalThis !== 'undefined' && globalThis !== targetWindow) {
    defineNonEnumerableHost(globalThis, bridge);
  }

  const dispatchReady = () => {
    try {
      if (typeof targetWindow?.dispatchEvent !== 'function') return;
      const detail = { host: 'userscript', version };
      const readyEvent = typeof CustomEvent === 'function' ? new CustomEvent(HOST_EVENTS.READY, { detail }) : Object.assign(new Event(HOST_EVENTS.READY), { detail });
      targetWindow.dispatchEvent(readyEvent);
    } catch (error) {
      logger.scope('bootstrap').warn(`Failed to dispatch ${HOST_EVENTS.READY} event:`, error);
    }
  };

  dispatchReady();
  try {
    targetWindow?.addEventListener?.(HOST_EVENTS.PING, dispatchReady);
  } catch {}

  logger.scope('bootstrap').log('SRemote Userscript Host Bridge is ready');

  return function cleanupHostExport() {
    try {
      targetWindow?.removeEventListener?.(HOST_EVENTS.PING, dispatchReady);
    } catch {}
    removeNonEnumerableHost(targetWindow);
    if (typeof globalThis !== 'undefined' && globalThis !== targetWindow) {
      removeNonEnumerableHost(globalThis);
    }
  };
}
