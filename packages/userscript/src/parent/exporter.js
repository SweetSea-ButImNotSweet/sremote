import { HOST_BRIDGE_KEY, HOST_EVENTS } from '@sremote/shared/public';
import { pageWindow } from '../core/config.js';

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
  const targetWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : pageWindow;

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
