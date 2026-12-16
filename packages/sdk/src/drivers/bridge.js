import { actions, ERROR_CODE, ensureActionResult, fail } from '@sremote/shared';
import { isNativeSRemoteInstance } from '../guard.js';

/**
 * BridgeDriver (Extensible Host Bridge)
 *
 * Connects the SDK to external high-privilege host environments via a minimal internal bridge contract.
 * Currently uses UserscriptTransport (Symbol.for('__sremote_native_driver__')).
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
    return false;
  }

  getApi(required = false) {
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
    if (required) {
      throw new Error('[SRemote:BridgeDriver] External host bridge not detected');
    }
    return null;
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

    try {
      const rawResult = await this._callRequired('execute', canonical, payload, { targetId: instanceId, passkey });

      return ensureActionResult(
        rawResult,
        { action: canonical, ...(instanceId ? { instanceId } : {}) },
        { undefinedValue: true, falseCode: ERROR_CODE.UNSUPPORTED_ACTION, falseMessage: `Host bridge did not handle '${canonical}'` },
      );
    } catch (err) {
      const msg = String(err?.message || err);
      const code = msg.includes('not supported') ? ERROR_CODE.UNSUPPORTED_ACTION : ERROR_CODE.COMMAND_FAILED;
      return fail(code, msg, { action: canonical, ...(instanceId ? { instanceId } : {}) });
    }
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

  getIframe(target, key) {
    return this._callOptional('instances.getIframe', null, target, this.getPasskey(key));
  }

  tag(target, tagName, key) {
    return this._callOptional('instances.tag', false, target, tagName, this.getPasskey(key));
  }

  untag(tagName, target = null, key = null) {
    return this._callOptional('instances.untag', false, tagName, target, this.getPasskey(key));
  }

  getByTag(tagName, key) {
    return this._callOptional('instances.getByTag', [], tagName, this.getPasskey(key));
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

  status(target, key) {
    return this._callOptional('status', null, target, this.getPasskey(key));
  }

  capabilities(target, key) {
    return this._callOptional('capabilities', null, target, this.getPasskey(key));
  }

  remove(instanceId, key) {
    return this._callOptional('instances.remove', false, instanceId, this.getPasskey(key));
  }
}
