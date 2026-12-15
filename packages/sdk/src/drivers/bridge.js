import { isNativeSRemoteInstance } from '../guard.js';
import { actions, ERROR_CODE, ok, fail } from '@sremote/shared';

const BRIDGE_ACTION_ROUTES = Object.freeze({
  play: { method: 'play', hasPayload: false, required: true },
  pause: { method: 'pause', hasPayload: false, required: true },
  toggle: { method: 'toggle', hasPayload: false, required: true },
  stop: { method: 'stop', hasPayload: false, required: true },
  seek: { method: 'seek', hasPayload: true, required: true },
  seekTo: { method: 'seekTo', hasPayload: true, required: true },
  seekToLive: { method: 'seekToLive', hasPayload: false, required: false, defaultVal: false },
  volume: { method: 'volume', hasPayload: true, required: true },
  mute: { method: 'mute', hasPayload: true, required: true },
  speed: { method: 'speed', hasPayload: true, required: true },
  pip: { method: 'pip', hasPayload: true, required: true },
  enterPip: { method: 'pip', hasPayload: true, fixedPayload: true, required: true },
  exitPip: { method: 'pip', hasPayload: true, fixedPayload: false, required: true },
  fullscreen: { method: 'fullscreen', hasPayload: true, required: false, defaultVal: false },
  enterFullscreen: { method: 'requestFullscreen', hasPayload: false, required: false, defaultVal: false },
  exitFullscreen: { method: 'exitFullscreen', hasPayload: false, required: false, defaultVal: false },
  load: { method: 'load', hasPayload: true, required: true },
  quality: { method: 'quality', hasPayload: true, required: false, defaultVal: undefined },
  getQualities: { method: 'getQualities', hasPayload: false, required: false, defaultVal: [] },
  subtitle: { method: 'subtitle', hasPayload: true, required: false, defaultVal: undefined },
  getSubtitles: { method: 'getSubtitles', hasPayload: false, required: false, defaultVal: [] },
  shuffle: { method: 'shuffle', hasPayload: true, required: false, defaultVal: undefined },
  repeat: { method: 'repeat', hasPayload: true, required: false, defaultVal: undefined },
  next: { method: 'next', hasPayload: false, required: false, defaultVal: undefined },
  previous: { method: 'previous', hasPayload: false, required: false, defaultVal: undefined },
  swap: { method: 'swap', hasPayload: true, required: false, defaultVal: undefined },
});

function normalizeBridgeResponse(raw, action, instanceId) {
  if (raw && typeof raw === 'object' && typeof raw.ok === 'boolean' && 'error' in raw) {
    return { action, ...(instanceId ? { instanceId } : {}), ...raw };
  }
  if (raw && typeof raw === 'object' && ('success' in raw || 'error' in raw)) {
    const isOk = raw.success !== false && !raw.error;
    const extra = {
      action: raw.action || action,
      ...(raw.instanceId !== undefined ? { instanceId: raw.instanceId } : instanceId ? { instanceId } : {}),
      ...(raw.state !== undefined ? { state: raw.state } : {}),
    };
    if (isOk) {
      return ok(raw.data !== undefined ? raw.data : raw.result !== undefined ? raw.result : true, extra);
    }
    return fail(raw.error || ERROR_CODE.COMMAND_FAILED, raw.message || String(raw.error || 'Bridge command failed'), extra);
  }
  if (raw === false) {
    return fail(ERROR_CODE.UNSUPPORTED_ACTION, `Host bridge did not handle '${action}'`, { action, ...(instanceId ? { instanceId } : {}) });
  }
  return ok(raw === undefined ? true : raw, { action, ...(instanceId ? { instanceId } : {}) });
}

/**
 * BridgeDriver (Extensible Host Bridge)
 *
 * Connects the SDK to external high-privilege host environments.
 * Currently uses UserscriptTransport (window.sremote / window.SRemote / GM).
 * Future-proofed for ElectronTransport and TauriTransport.
 */
export class BridgeDriver {
  constructor(options = {}) {
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;
    this.transportType = options.transport || 'userscript'; // 'userscript' | 'electron' | 'tauri'
  }

  getPasskey(key) {
    return key || this.options.passkey || null;
  }

  isAvailable() {
    if (typeof window === 'undefined') return false;
    if (typeof globalThis !== 'undefined') {
      const nativeDriver = globalThis[Symbol.for('__sremote_native_driver__')];
      if (nativeDriver && isNativeSRemoteInstance(nativeDriver)) {
        return true;
      }
      const internalBridge = globalThis[Symbol.for('__sremote_internal_bridge__')];
      if (internalBridge && isNativeSRemoteInstance(internalBridge)) {
        return true;
      }
    }
    const api = window.SRemote;
    // Do not treat wrapper itself as external bridge
    if (api?.[Symbol.for('__sremote_source__')] === 'wrapper') {
      return false;
    }
    return isNativeSRemoteInstance(api);
  }

  getApi(required = false) {
    if (typeof window === 'undefined') {
      if (required) throw new Error('[SRemote:BridgeDriver] External host bridge not detected');
      return null;
    }
    if (typeof globalThis !== 'undefined') {
      const nativeDriver = globalThis[Symbol.for('__sremote_native_driver__')];
      if (nativeDriver && isNativeSRemoteInstance(nativeDriver)) {
        return nativeDriver;
      }
      const internalBridge = globalThis[Symbol.for('__sremote_internal_bridge__')];
      if (internalBridge && isNativeSRemoteInstance(internalBridge)) {
        return internalBridge;
      }
    }
    const api = window.SRemote || null;
    if (api?.[Symbol.for('__sremote_source__')] === 'wrapper') {
      return null;
    }
    const nativeApi = isNativeSRemoteInstance(api) ? api : null;
    if (required && !nativeApi) {
      throw new Error('[SRemote:BridgeDriver] External host bridge not detected');
    }
    return nativeApi;
  }

  _resolveMethod(api, methodPath) {
    if (!api || !methodPath) return null;
    const parts = methodPath.split('.');
    let cur = api;
    let parent = null;
    for (const part of parts) {
      if (!cur || (typeof cur !== 'object' && typeof cur !== 'function')) return null;
      parent = cur;
      cur = cur[part];
    }
    if (typeof cur !== 'function') return null;
    return { fn: cur, context: parent };
  }

  _callRequired(method, ...args) {
    const api = this.getApi(true);
    const resolved = this._resolveMethod(api, method);
    if (!resolved) {
      throw new Error(`[SRemote:BridgeDriver] Method '${method}' not supported by host bridge`);
    }
    if (this.logger?.scope) {
      this.logger.scope('action').log(`(BridgeDriver) Forwarding '${method}' to Host (${this.transportType})`, ...args);
    }
    return resolved.fn.call(resolved.context, ...args);
  }

  _callOptional(method, defaultVal, ...args) {
    const api = this.getApi();
    const resolved = this._resolveMethod(api, method);
    if (!resolved) return defaultVal;
    return resolved.fn.call(resolved.context, ...args);
  }

  /**
   * Unified Driver Execution Contract
   * @param {string} actionName - Canonical or alias action name
   * @param {*} payload - Action parameter/payload
   * @param {Object} context - Execution context { targetId, passkey, source, timestamp }
   * @returns {Promise<import('@sremote/shared').SRemoteActionResult>}
   */
  async execute(actionName, payload, context = {}) {
    const instanceId = context?.targetId ?? null;
    const passkey = this.getPasskey(context?.passkey);
    const canonical = actions.resolve(actionName) || String(actionName || '');
    const route = BRIDGE_ACTION_ROUTES[canonical];

    let rawResult;
    if (!route) {
      rawResult = await this._callOptional(canonical, undefined, payload, instanceId, passkey);
    } else if (route.hasPayload) {
      const arg = 'fixedPayload' in route ? route.fixedPayload : payload;
      rawResult = route.required
        ? await this._callRequired(route.method, arg, instanceId, passkey)
        : await this._callOptional(route.method, route.defaultVal, arg, instanceId, passkey);
    } else {
      rawResult = route.required
        ? await this._callRequired(route.method, instanceId, passkey)
        : await this._callOptional(route.method, route.defaultVal, instanceId, passkey);
    }

    return normalizeBridgeResponse(rawResult, canonical, instanceId);
  }

  on(event, callback, key) {
    const api = this.getApi(true);
    const resolved = this._resolveMethod(api, 'on');
    if (!resolved) throw new Error('[SRemote:BridgeDriver] Host does not support .on()');
    return resolved.fn.call(resolved.context, event, callback, this.getPasskey(key));
  }

  off(event, callback, key) {
    const api = this.getApi();
    const resolved = this._resolveMethod(api, 'off');
    if (resolved) {
      return resolved.fn.call(resolved.context, event, callback, this.getPasskey(key));
    }
  }

  lock(key) {
    const api = this.getApi();
    const resolved = this._resolveMethod(api, 'lock');
    if (resolved) {
      return resolved.fn.call(resolved.context, this.getPasskey(key));
    }
    return false;
  }

  async emit(event, payload, key) {
    return this._callOptional('emit', undefined, event, payload, this.getPasskey(key));
  }

  async call(action, params, instanceId, key) {
    return this._callRequired('rpc.call', action, params, instanceId, this.getPasskey(key));
  }

  async postWindowMessage(msg, origin, instanceId, from, key) {
    return this._callRequired('rpc.postMessage', msg, origin, instanceId, from, this.getPasskey(key));
  }

  getIframe(instanceId, key) {
    return this._callOptional('instances.getIframe', null, instanceId, this.getPasskey(key));
  }

  assignId(iframeOrSelector, customId) {
    return this._callOptional('instances.assign', false, iframeOrSelector, customId);
  }

  setMultiMode(mode, key) {
    return this._callOptional('instances.setMultiMode', undefined, mode, this.getPasskey(key));
  }

  isMultiMode(key) {
    return this._callOptional('instances.isMultiMode', false, this.getPasskey(key));
  }

  setExclusive(mode, key) {
    return this._callOptional('instances.setExclusive', undefined, mode, this.getPasskey(key));
  }

  query(key) {
    return this._callOptional('instances.query', [], this.getPasskey(key));
  }

  note(dict, key) {
    return this._callOptional('instances.note', undefined, dict, this.getPasskey(key));
  }

  list(key) {
    return this._callOptional('instances.list', [], this.getPasskey(key));
  }

  remove(instanceId, key) {
    return this._callOptional('instances.remove', false, instanceId, this.getPasskey(key));
  }
}

// Backward-compatible alias
export { BridgeDriver as UserscriptDriver };
