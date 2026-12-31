import { ERROR_CODE, fail, isActionResult, ok, packet } from '@sremote/shared/public';

function resolveIframeElement(instanceManager, target) {
  const key = instanceManager.resolve(target);
  if (!key) return null;
  const entry = instanceManager.instances.get(key);
  const element = entry?.element || entry?.iframeEl;
  if (element?.isConnected) return element;
  return null;
}

function sendWindowMessage({ instanceManager, logger, payload, targetId }) {
  const resolvedKey = targetId ? instanceManager.resolve(targetId) : instanceManager.getLatestActiveInstanceId();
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
    target.port.postMessage(packet.control('bridge_post', { payload: message, targetOrigin }, target.channelToken || null));
    return ok(true, { target: target.target, channel: 'messagePort' });
  } catch (error) {
    logger.scope('rpc').warn('Error in postWindowMessage via MessagePort bridge:', error);
    return fail(ERROR_CODE.COMMAND_FAILED, String(error?.message || error), { target: target.target });
  }
}

function createMethodRegistry({ kernel, logger }) {
  const { instanceManager, transportManager } = kernel;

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
          const activated = kernel.activate({
            target: options.target || null,
            css: typeof options.css === 'string' ? options.css : null,
            treatAlmostEndAsEnd: typeof options.treatAlmostEndAsEnd === 'boolean' ? options.treatAlmostEndAsEnd : null,
            trackParent: typeof options.trackParent === 'boolean' ? options.trackParent : undefined,
          });
          logger.scope('hello').log('Parent initiated hello discovery ->', { hasTarget: Boolean(options.target), hasCss: Boolean(options.css) });
          return ok(activated);
        },
      },
    ],
    [
      'lifecycle.lock',
      {
        requiresAuth: false,
        handler: ({ passkey }) => {
          instanceManager.setSessionLocked(true, passkey);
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
      return kernel.dispatchCommand(methodName, payload, targetId, passkey, commandId);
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
