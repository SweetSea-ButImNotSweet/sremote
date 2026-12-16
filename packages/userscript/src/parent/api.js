import { logger, pageWindow } from '../config.js';
import { NS, VERSION } from '../const.js';
import { createCssHandlers } from './handlers/css.js';
import { createInstancesHandlers } from './handlers/instances.js';
import { createLifecycleHandlers } from './handlers/lifecycle.js';
import { createRpcHandlers } from './handlers/rpc.js';

const BRIDGE_ZERO_ARG_COMMANDS = ['play', 'pause', 'toggle', 'stop', 'seekToLive', 'next', 'previous'];
const BRIDGE_VALUE_COMMANDS = ['seek', 'seekTo', 'volume', 'mute', 'speed', 'quality', 'subtitle', 'shuffle', 'repeat', 'load', 'swap'];

export function createExportedApi({ instanceManager, dispatchCommand, validateDomainAccess, topMediaTracker = null, transportManager = null, onHelloInitiated = null }) {
  // 1. Initialize Domain Handlers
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

  // 2. Build Internal Bridge Object directly (no buildSRemoteApi)
  const bridgeCommands = {};
  for (const action of BRIDGE_ZERO_ARG_COMMANDS) {
    bridgeCommands[action] = (targetOrId, key) => dispatchCommand(action, undefined, targetOrId, key);
  }
  for (const action of BRIDGE_VALUE_COMMANDS) {
    bridgeCommands[action] = (val, targetOrId, key) => dispatchCommand(action, val, targetOrId, key);
  }

  let exportedApi;

  exportedApi = Object.freeze({
    ...bridgeCommands,
    requestFullscreen: (targetOrId, key) => dispatchCommand('enterFullscreen', undefined, targetOrId, key),
    exitFullscreen: (targetOrId, key) => dispatchCommand('exitFullscreen', undefined, targetOrId, key),
    pip: (enable, targetOrId, key) => {
      const _instanceId = typeof enable === 'string' ? enable : targetOrId;
      const _enabled = typeof enable === 'boolean' ? enable : undefined;
      return dispatchCommand(_enabled === true ? 'enterPip' : _enabled === false ? 'exitPip' : 'pip', undefined, _instanceId, key);
    },
    fullscreen: (enable, targetOrId, key) => {
      const _instanceId = typeof enable === 'string' ? enable : targetOrId;
      const _enabled = typeof enable === 'boolean' ? enable : undefined;
      return dispatchCommand(_enabled === true ? 'enterFullscreen' : _enabled === false ? 'exitFullscreen' : 'fullscreen', _enabled, _instanceId, key);
    },
    status: instancesHandlers.getStatus,
    capabilities: instancesHandlers.getCapabilities,
    getQualities: instancesHandlers.getQualities,
    getSubtitles: instancesHandlers.getSubtitles,
    isLive: instancesHandlers.isLive,
    isFullscreen: instancesHandlers.isFullscreen,
    bufferedRanges: instancesHandlers.bufferedRanges,
    seekableRanges: instancesHandlers.seekableRanges,

    instances: Object.freeze({
      list: instancesHandlers.listInstances,
      get: instancesHandlers.getStatus,
      capabilities: instancesHandlers.getCapabilities,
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

  // Register Native Driver to internal Symbols for 100% collision-free SDK discovery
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
