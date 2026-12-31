import { EVENT_CATALOG } from '@sremote/shared/public';
import { logger, pageWindow } from '../config.js';
import { VERSION } from '../const.js';
import { createInstancesHandlers } from './handlers/instances.js';
import { createLifecycleHandlers } from './handlers/lifecycle.js';
import { createRpcHandlers } from './handlers/rpc.js';

export function createExportedApi({ instanceManager, dispatchCommand, validateDomainAccess, topMediaTracker = null, transportManager = null, onHelloInitiated = null }) {
  const instancesHandlers = createInstancesHandlers({ instanceManager, transportManager, validateDomainAccess, logger });
  const rpcHandlers = createRpcHandlers({ instanceManager, validateDomainAccess, getIframeElement: instancesHandlers.getIframeElement, logger });
  const lifecycleHandlers = createLifecycleHandlers({ instanceManager, validateDomainAccess, topMediaTracker, transportManager, onHelloInitiated, logger });

  const request = (scope, action, payload = null, ctx = {}) => {
    const targetId = ctx?.targetId ?? null;
    const passkey = ctx?.passkey ?? null;

    if (scope === 'instances') {
      switch (action) {
        case 'list':
          return instancesHandlers.listInstances(passkey);
        case 'getByTag':
          return instancesHandlers.getByTag(payload, passkey);
        case 'note':
          return instancesHandlers.annotateInstances(payload, passkey);
        case 'tag':
          return instancesHandlers.tagInstance(targetId, payload, passkey);
        case 'untag':
          return instancesHandlers.untagInstance(payload, targetId, passkey);
        case 'getIframe':
          return instancesHandlers.getIframeElement(targetId, passkey);
        case 'remove':
          return instancesHandlers.removeInstance(targetId, passkey);
        case 'status':
          return instancesHandlers.getStatus(targetId, passkey);
        case 'capabilities':
          return instancesHandlers.getCapabilities(targetId, passkey);
        default:
          return null;
      }
    }

    if (scope === 'lifecycle') {
      switch (action) {
        case 'hello': {
          const helloOptions = { ...(payload && typeof payload === 'object' ? payload : {}), ...(passkey && !payload?.key ? { key: passkey } : {}) };
          return lifecycleHandlers.broadcastHello(helloOptions);
        }
        case 'lock':
          return lifecycleHandlers.lockSession(passkey);
        default:
          return false;
      }
    }

    if (scope === 'window' && action === 'postMessage') {
      return rpcHandlers.postWindowMessage(payload?.message, payload?.targetOrigin ?? '*', targetId, payload?.from ?? 'parent', passkey);
    }

    return null;
  };

  let dispatchReady = () => {};

  const nativeDriver = Object.freeze({
    execute: (action, payload, ctx = {}) => dispatchCommand(action, payload, ctx?.targetId ?? null, ctx?.passkey ?? null, ctx?.cmdId ?? null),
    request,
    on: lifecycleHandlers.onEvent,
    off: lifecycleHandlers.offEvent,
    isSremoteNative: true,
    [Symbol.for('__sremote_native_driver__')]: true,
    get logLevel() {
      return logger.level;
    },
    destroy() {
      try {
        targetWin?.removeEventListener?.(clientPingEventName, dispatchReady);
      } catch {}
      if (transportManager && typeof transportManager.destroy === 'function') {
        transportManager.destroy();
      }
      if (topMediaTracker && typeof topMediaTracker.destroy === 'function') {
        topMediaTracker.destroy();
      }
      instanceManager?.eventBus?.destroy?.();
    },
  });

  // Register Native Driver to internal Symbol for collision-free SDK discovery (no window.SRemote exposure)
  const targetWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : pageWindow;
  try {
    if (targetWin) {
      targetWin[Symbol.for('__sremote_native_driver__')] = nativeDriver;
    }
    if (typeof globalThis !== 'undefined' && globalThis !== targetWin) {
      globalThis[Symbol.for('__sremote_native_driver__')] = nativeDriver;
    }
  } catch {}

  const driverReadyEventName = EVENT_CATALOG.system[3];
  const clientPingEventName = EVENT_CATALOG.system[4];

  // Proactively dispatch 'sremote:driver:ready' and listen for late-loading SDK ping
  dispatchReady = () => {
    try {
      if (typeof targetWin?.dispatchEvent === 'function') {
        const driverDetail = { version: VERSION, isSremoteNative: true };
        const driverReadyEvent =
          typeof CustomEvent === 'function'
            ? new CustomEvent(driverReadyEventName, { detail: driverDetail })
            : Object.assign(new Event(driverReadyEventName), { detail: driverDetail });
        targetWin.dispatchEvent(driverReadyEvent);
      }
    } catch (err) {
      logger.scope('bootstrap').warn(`Failed to dispatch ${driverReadyEventName} event:`, err);
    }
  };

  dispatchReady();

  try {
    targetWin?.addEventListener?.(clientPingEventName, dispatchReady);
  } catch {}

  logger.scope('bootstrap').log('SRemote Native Driver is ready');
  return nativeDriver;
}
