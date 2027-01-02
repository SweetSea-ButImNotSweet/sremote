import { normalizeTarget, toActionResult } from '@sremote/shared/internal';
import { ERROR_CODE, fail, HOST_BRIDGE_KEY, isActionResult } from '@sremote/shared/public';

function isSRemoteHostBridge(target) {
  if (!target || typeof target !== 'object') return false;
  if (target[Symbol.for('__sremote_source__')] === 'sdk') return false;
  return typeof target.getCapabilities === 'function' && typeof target.invoke === 'function' && typeof target.subscribe === 'function';
}

function createTauriHostAdapter() {
  if (typeof globalThis === 'undefined') return null;
  const tauri = globalThis.__TAURI__;
  const coreInvoke = tauri?.core?.invoke || globalThis.__TAURI_INTERNALS__?.invoke;
  const eventListen = tauri?.event?.listen;
  if (typeof coreInvoke !== 'function') return null;

  return {
    getCapabilities: () => ({ host: 'tauri', version: tauri?.app?.getVersion?.() || 'unknown', logLevel: 1 }),
    invoke: (method, payload = null, context = {}) => coreInvoke('sremote_invoke', { method, payload, context }),
    subscribe: (event, handler) => {
      if (typeof eventListen !== 'function') return () => {};
      let unlisten = null;
      let cancelled = false;
      Promise.resolve(eventListen(`sremote:${event}`, evt => handler(evt?.payload ?? evt))).then(fn => {
        if (cancelled && typeof fn === 'function') fn();
        else unlisten = fn;
      });
      return () => {
        cancelled = true;
        if (typeof unlisten === 'function') unlisten();
      };
    },
  };
}

/**
 * BridgeDriver (Unified Cross-Platform Host Bridge)
 *
 * Connects the SDK to external host environments (Userscript, Electron contextBridge, Tauri)
 * via the 3-method async contract: { getCapabilities(), invoke(method, payload, context), subscribe(event, handler, options) }.
 */
export class BridgeDriver {
  constructor(options = {}) {
    this.name = 'bridge';
    this.enabled = options.enabled !== false;
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;
    this.instanceManager = options.instanceManager || null;
    this.hostBridge = options.hostBridge || null;
    this.transportType = options.transport || 'auto';
  }

  getPasskey(key) {
    return key || this.options.passkey || null;
  }

  getHostBridge(required = false) {
    if (!this.enabled) {
      if (required) {
        throw new Error('[SRemote:BridgeDriver] BridgeDriver is disabled when scanDOM is false');
      }
      return null;
    }
    if (this.hostBridge && isSRemoteHostBridge(this.hostBridge)) {
      return this.hostBridge;
    }
    if (typeof globalThis !== 'undefined') {
      const globalHost = globalThis[HOST_BRIDGE_KEY];
      if (globalHost && isSRemoteHostBridge(globalHost)) {
        return globalHost;
      }
      const tauriHost = createTauriHostAdapter();
      if (tauriHost && isSRemoteHostBridge(tauriHost)) {
        this.hostBridge = tauriHost;
        return tauriHost;
      }
    }
    if (required) {
      throw new Error('[SRemote:BridgeDriver] External host bridge not detected');
    }
    return null;
  }

  isAvailable() {
    return Boolean(this.getHostBridge());
  }

  getCapabilities() {
    const bridge = this.getHostBridge();
    return bridge ? bridge.getCapabilities() : null;
  }

  getLogLevel() {
    const capabilities = this.getCapabilities();
    return capabilities && typeof capabilities.logLevel === 'number' ? capabilities.logLevel : null;
  }

  resolve(target) {
    if (!this.isAvailable()) return null;
    const descriptor = normalizeTarget(target);
    const targetKey =
      descriptor.kind === 'element'
        ? descriptor.element
        : descriptor.kind === 'selector'
          ? descriptor.element || descriptor.selector
          : descriptor.adapter || descriptor.tag || descriptor.element || descriptor.selector || this.instanceManager?.getLatestActiveKey?.() || null;
    return { source: 'bridge', targetKey, instance: null };
  }

  inspect(target) {
    if (!this.isAvailable() || !this.instanceManager) return null;
    const resolvedId = this.instanceManager.resolve(target);
    const info = resolvedId ? this.instanceManager.toInfo(resolvedId) : null;
    if (!info) return null;
    return { state: info.mediaState || null, capabilities: info.capabilities || null };
  }

  async execute(command) {
    const targetId = command?.resolved?.targetKey ?? command?.target ?? null;
    return this.invoke(command?.action, command?.value, { targetId, passkey: command?.passkey, commandId: command?.commandId });
  }

  /**
   * Unified Async Host RPC Contract.
   * Routes both media commands and host operations ('instances.*', 'lifecycle.*', 'window.*').
   */
  async invoke(method, payload = null, context = {}) {
    const instanceId = context?.targetId ?? null;
    const passkey = this.getPasskey(context?.passkey);
    const commandId = context?.id ?? context?.commandId ?? context?.cmdId ?? null;
    const methodName = String(method || '');

    try {
      const bridge = this.getHostBridge(true);
      if (this.logger?.scope) {
        const hostType = bridge.getCapabilities?.()?.host || this.transportType;
        this.logger.scope('action').log(`(BridgeDriver) Invoking '${methodName}' on Host (${hostType})`, { payload, instanceId });
      }
      const rawResult = await bridge.invoke(methodName, payload, { targetId: instanceId, passkey, commandId });
      if (isActionResult(rawResult)) return rawResult;

      return toActionResult(
        rawResult,
        { action: methodName, ...(instanceId ? { instanceId } : {}) },
        { undefinedValue: true, falseCode: ERROR_CODE.UNSUPPORTED_ACTION, falseMessage: `Host bridge did not handle '${methodName}'` },
      );
    } catch (error) {
      const message = String(error?.message || error);
      const code = message.includes('not supported') ? ERROR_CODE.UNSUPPORTED_ACTION : ERROR_CODE.COMMAND_FAILED;
      return fail(code, message, { action: methodName, ...(instanceId ? { instanceId } : {}) });
    }
  }

  /**
   * Hydrates the local instanceManager cache from the host's current instance list.
   */
  async hydrateInstances(options = {}) {
    if (!this.isAvailable() || !this.instanceManager) return [];
    const result = await this.invoke('instances.list', null, options);
    const items = result?.ok && Array.isArray(result.data) ? result.data : [];
    for (const item of items) {
      const key = item?.target || item?.element || (typeof item === 'string' ? item : item?.instanceId);
      if (key && !this.instanceManager.has(key)) {
        this.instanceManager.register(key, { ...item, source: item.source || 'bridge' });
      }
    }
    return items;
  }

  subscribe(event, callback, keyOrOptions) {
    const bridge = this.getHostBridge(true);
    const key = typeof keyOrOptions === 'object' && keyOrOptions !== null ? keyOrOptions.key : keyOrOptions;
    const options = typeof keyOrOptions === 'object' && keyOrOptions !== null ? { ...keyOrOptions, key: this.getPasskey(key) } : { key: this.getPasskey(key) };
    return bridge.subscribe(event, callback, options);
  }

  destroy() {
    this.hostBridge = null;
  }
}
