import { actions, ERROR_CODE, fail } from '@sremote/shared/public';
import { toResult } from '@sremote/shared/internal';
import { isNativeSRemoteInstance } from '../guard.js';

/**
 * BridgeDriver (Minimal Host Bridge)
 *
 * Connects the SDK to external high-privilege host environments via a minimal internal bridge contract:
 *   { isSremoteNative, logLevel, execute(action, payload, ctx), request(scope, action, payload, ctx), on, off, destroy }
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
    }
    return false;
  }

  getApi(required = false) {
    if (typeof globalThis !== 'undefined') {
      const nativeDriver = globalThis[Symbol.for('__sremote_native_driver__')];
      if (nativeDriver && isNativeSRemoteInstance(nativeDriver)) {
        return nativeDriver;
      }
    }
    if (required) {
      throw new Error('[SRemote:BridgeDriver] External host bridge not detected');
    }
    return null;
  }

  getLogLevel() {
    const api = this.getApi();
    return api && typeof api.logLevel === 'number' ? api.logLevel : null;
  }

  /**
   * Unified Driver Execution Contract (routes media & iframe COMMANDs over MessagePort)
   * @param {string} actionName - Canonical or alias action name
   * @param {*} payload - Action parameter/payload
   * @param {Object} context - Execution context { targetId, passkey, cmdId, source, timestamp }
   * @returns {Promise<import('@sremote/shared').SRemoteActionResult>}
   */
  async execute(actionName, payload, context = {}) {
    const instanceId = context?.targetId ?? null;
    const passkey = this.getPasskey(context?.passkey);
    const cmdId = context?.cmdId ?? null;
    const canonical = context?.isCanonical ? String(actionName || '') : actions.resolve(actionName) || String(actionName || '');

    try {
      const api = this.getApi(true);
      if (typeof api.execute !== 'function') {
        throw new Error("[SRemote:BridgeDriver] Method 'execute' not supported by host bridge");
      }
      if (this.logger?.scope) {
        this.logger.scope('action').log(`(BridgeDriver) Forwarding '${canonical}' to Host (${this.transportType})`, { payload, instanceId });
      }
      const rawResult = await api.execute(canonical, payload, { targetId: instanceId, passkey, cmdId });

      return toResult(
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

  /**
   * Unified Host Bridge Request Contract (routes host-local instances, lifecycle, and window ops).
   * @param {'instances'|'lifecycle'|'window'} scope
   * @param {string} action
   * @param {*} [payload=null]
   * @param {Object} [context={}]
   * @param {*} [fallback=null]
   */
  request(scope, action, payload = null, context = {}, fallback = null) {
    const api = this.getApi();
    if (!api || typeof api.request !== 'function') return fallback;
    const passkey = this.getPasskey(context?.passkey);
    const targetId = context?.targetId ?? null;
    return api.request(scope, action, payload, { targetId, passkey, cmdId: context?.cmdId ?? null });
  }

  list(options = {}) {
    return this.request('instances', 'list', null, options, []);
  }

  status(targetId, options = {}) {
    return this.request('instances', 'status', null, { ...options, targetId }, null);
  }

  capabilities(targetId, options = {}) {
    return this.request('instances', 'capabilities', null, { ...options, targetId }, null);
  }

  on(event, callback, keyOrOptions) {
    const api = this.getApi(true);
    if (typeof api.on !== 'function') throw new Error('[SRemote:BridgeDriver] Host does not support .on()');
    const key = typeof keyOrOptions === 'object' && keyOrOptions !== null ? keyOrOptions.key : keyOrOptions;
    const options = typeof keyOrOptions === 'object' && keyOrOptions !== null ? { ...keyOrOptions, key: this.getPasskey(key) } : this.getPasskey(key);
    return api.on(event, callback, options);
  }

  off(event, callback, keyOrOptions) {
    const api = this.getApi();
    if (api && typeof api.off === 'function') {
      const key = typeof keyOrOptions === 'object' && keyOrOptions !== null ? keyOrOptions.key : keyOrOptions;
      return api.off(event, callback, this.getPasskey(key));
    }
  }

  destroy() {
    const api = this.getApi();
    if (api && typeof api.destroy === 'function') {
      api.destroy();
    }
  }
}
