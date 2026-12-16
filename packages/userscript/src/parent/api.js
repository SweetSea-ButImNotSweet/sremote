import { logger, pageWindow } from '../config.js';
import { NS, VERSION } from '../const.js';
import { createCssHandlers } from './handlers/css.js';
import { createInstancesHandlers } from './handlers/instances.js';
import { createLifecycleHandlers } from './handlers/lifecycle.js';
import { createRpcHandlers } from './handlers/rpc.js';

export function createExportedApi({ instanceManager, dispatchCommand, validateDomainAccess, topMediaTracker = null, transportManager = null, onHelloInitiated = null }) {
  const instancesHandlers = createInstancesHandlers({ instanceManager, transportManager, validateDomainAccess, logger });
  const rpcHandlers = createRpcHandlers({ instanceManager, validateDomainAccess, getIframeElement: instancesHandlers.getIframeElement, logger, NS });
  const cssHandlers = createCssHandlers({ rpcCall: rpcHandlers.rpcCall });
  const lifecycleHandlers = createLifecycleHandlers({ instanceManager, validateDomainAccess, dispatchCommand, topMediaTracker, transportManager, logger, NS });

  const helloWithInitiateTracking = (...args) => {
    try {
      onHelloInitiated?.();
    } catch {}
    return lifecycleHandlers.broadcastHello(...args);
  };

  let exportedApi;

  exportedApi = Object.freeze({
    execute: (action, payload, ctx = {}) => dispatchCommand(action, payload, ctx?.targetId ?? null, ctx?.passkey ?? null),
    status: instancesHandlers.getStatus,
    capabilities: instancesHandlers.getCapabilities,

    instances: Object.freeze({
      list: instancesHandlers.listInstances,
      getIframe: instancesHandlers.getIframeElement,
      tag: instancesHandlers.tagInstance,
      untag: instancesHandlers.untagInstance,
      getByTag: instancesHandlers.getByTag,
      query: instancesHandlers.queryInstances,
      note: instancesHandlers.annotateInstances,
      remove: instancesHandlers.removeInstance,
    }),

    rpc: Object.freeze({
      call: rpcHandlers.rpcCall,
      postMessage: rpcHandlers.postWindowMessage,
      onMessage: (handler, key) => exportedApi.on('iframe:message', handler, key),
    }),

    css: Object.freeze({
      set: cssHandlers.setIframeCSS,
      get: cssHandlers.getIframeCSS,
      remove: cssHandlers.removeIframeCSS,
    }),

    on: lifecycleHandlers.onEvent,
    off: lifecycleHandlers.offEvent,
    hello: helloWithInitiateTracking,
    lock: lifecycleHandlers.lockSession,
    bindMetadata: lifecycleHandlers.bindMetadata,

    isSremoteNative: true,
    [Symbol.for('__sremote_native_driver__')]: true,
    [Symbol.for('__sremote_native__')]: true,
    [Symbol.for('__sremote_driver__')]: true,
    get logLevel() {
      return logger.level;
    },
    destroy() {
      if (transportManager && typeof transportManager.destroy === 'function') {
        transportManager.destroy();
      }
      if (topMediaTracker && typeof topMediaTracker.destroy === 'function') {
        topMediaTracker.destroy();
      }
    },
  });

  // Register Native Driver to internal Symbols for collision-free SDK discovery (no window.SRemote exposure)
  const targetWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : pageWindow;
  try {
    if (targetWin) {
      targetWin[Symbol.for('__sremote_native_driver__')] = exportedApi;
      targetWin[Symbol.for('__sremote_internal_bridge__')] = exportedApi;
    }
    if (typeof globalThis !== 'undefined' && globalThis !== targetWin) {
      globalThis[Symbol.for('__sremote_native_driver__')] = exportedApi;
      globalThis[Symbol.for('__sremote_internal_bridge__')] = exportedApi;
    }
  } catch {}

  // Proactively dispatch 'sremote:driver:ready' and listen for late-loading SDK ping
  const dispatchReady = () => {
    try {
      if (typeof targetWin?.dispatchEvent === 'function') {
        const driverDetail = { version: VERSION, isSremoteNative: true, driver: exportedApi, api: exportedApi };
        const driverReadyEvent =
          typeof CustomEvent === 'function'
            ? new CustomEvent('sremote:driver:ready', { detail: driverDetail })
            : Object.assign(new Event('sremote:driver:ready'), { detail: driverDetail });
        targetWin.dispatchEvent(driverReadyEvent);
      }
    } catch (err) {
      logger.scope('bootstrap').warn('Failed to dispatch sremote:driver:ready event:', err);
    }
  };

  dispatchReady();

  try {
    targetWin?.addEventListener?.('sremote:client:ping', dispatchReady);
  } catch {}

  logger.scope('bootstrap').log('SRemote Native Driver is ready');
  return exportedApi;
}
