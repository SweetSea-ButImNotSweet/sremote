import { actions, ERROR_CODE } from '@sremote/shared/public';
import { classifyTarget, evaluateCapabilities, instance, readSnapshot } from '@sremote/shared/internal';
import { executeResolvedTarget } from './exec-helper.js';

export class AdapterDriver {
  constructor(options = {}) {
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;
    this.instanceManager = options.instanceManager || instance.createManager({ ns: 'sremote:', logger: this.logger || undefined });
  }

  get adaptersMap() {
    const map = new Map();
    for (const [id, entry] of this.instanceManager.instances.entries()) {
      if (entry.source === 'adapter' && entry.adapter) {
        map.set(id, entry.adapter);
      }
    }
    return map;
  }

  isAvailable() {
    return this.adaptersMap.size > 0;
  }

  has(instanceId) {
    if (!instanceId) return false;
    return this.adaptersMap.has(instanceId);
  }

  get(instanceId) {
    if (instanceId) return this.adaptersMap.get(instanceId) || null;
    if (this.adaptersMap.size === 1) return Array.from(this.adaptersMap.values())[0] || null;
    return null;
  }

  list() {
    return this.instanceManager.list({ source: 'adapter' });
  }

  register(rawAdapter, customInstanceId = null, adapterOptions = {}) {
    if (!rawAdapter || typeof rawAdapter !== 'object') return null;

    let targetId = customInstanceId;
    let extraOpts = adapterOptions;
    if (customInstanceId && typeof customInstanceId === 'object') {
      extraOpts = customInstanceId;
      targetId = extraOpts.instanceId || null;
    }
    targetId = targetId || instance.generateId('adapter');

    const onEmit = (ev, payload) => {
      if (this.options.emitter && typeof this.options.emitter.emit === 'function') {
        this.options.emitter.emit(ev, payload);
      }
      if (this.instanceManager?.emitGlobalEvent) {
        this.instanceManager.emitGlobalEvent(ev, payload);
      }
    };

    const wrapped = actions.wrapAdapter(rawAdapter, { instanceId: targetId, logger: this.logger, onEmit, ...extraOpts });

    this.instanceManager.register(targetId, {
      source: 'adapter',
      mediaType: 'adapter',
      status: 'ready',
      adapter: wrapped,
      element: wrapped.mediaElement || wrapped.element || null,
      capabilities: evaluateCapabilities(wrapped),
      name: wrapped?.name || targetId,
    });

    if (this.logger?.scope) {
      this.logger.scope('adapter').log(`Registered Adapter [${wrapped.name || targetId}]`, { instanceId: targetId });
    }

    return targetId;
  }

  unregister(instanceId) {
    if (instanceId) {
      return this.instanceManager.unregisterInstance(instanceId);
    }
    for (const id of Array.from(this.adaptersMap.keys())) {
      this.instanceManager.unregisterInstance(id);
    }
    return true;
  }

  capabilities(instanceId) {
    const ad = this.get(instanceId);
    if (!ad) return null;
    return evaluateCapabilities(ad);
  }

  status(instanceId) {
    const ad = this.get(instanceId);
    if (!ad) return null;
    return readSnapshot(ad);
  }

  _findConnectedAdapter(preferredId = null) {
    const map = this.adaptersMap;
    if (map.size === 0) return null;

    // Prune detached DOM nodes; every remaining entry is guaranteed connected
    for (const [id, ad] of Array.from(map.entries())) {
      const el = ad?.mediaElement || ad?.element;
      if (typeof el?.isConnected !== 'undefined' && !el.isConnected) {
        this.instanceManager.unregisterInstance(id);
        map.delete(id);
      }
    }

    if (map.size === 0) return null;
    if (preferredId && map.has(preferredId)) {
      return { instance: map.get(preferredId), instanceId: preferredId };
    }

    const entries = Array.from(map.entries());
    const [latestId, latestAd] = entries[entries.length - 1];
    return { instance: latestAd, instanceId: latestId };
  }

  resolveTarget(target) {
    const classified = classifyTarget(target);
    if (classified.kind === 'id_or_tag' && this.adaptersMap.has(classified.value)) {
      return { instance: this.adaptersMap.get(classified.value), instanceId: classified.value };
    }
    if (classified.kind === 'default' && this.adaptersMap.size > 0) {
      if (this.adaptersMap.size > 1) {
        return { ambiguous: true, count: this.adaptersMap.size };
      }
      const activeId = this.instanceManager?.getLatestActiveInstanceId?.() || this.instanceManager?.currentActiveInstanceId;
      return this._findConnectedAdapter(activeId);
    }
    return null;
  }

  /**
   * Unified Driver Execution Contract
   * @param {string} actionName - Canonical or alias action name
   * @param {*} payload - Parameter or payload for the action
   * @param {Object} context - Execution context { targetId, passkey, source, timestamp }
   * @returns {Promise<import('@sremote/shared').SRemoteActionResult>}
   */
  async execute(actionName, payload, context = {}) {
    return executeResolvedTarget(this, actionName, payload, context, {
      notFoundCode: ERROR_CODE.INSTANCE_NOT_FOUND,
      notFoundMessage: target => `Adapter target '${target || 'default'}' not found`,
      getInstanceId: resolved => resolved.instanceId || 'adapter',
      formatLog: (canonical, resolved, instId) => `(AdapterDriver) Executing '${canonical}' via Adapter [${resolved.instance?.name || instId}]`,
    });
  }
}
