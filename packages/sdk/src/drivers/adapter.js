import { actions, ERROR_CODE, fail } from '@sremote/shared/public';
import { dom, evaluateCapabilities, instance, normalizeTarget, readSnapshot } from '@sremote/shared/internal';

export class AdapterDriver {
  constructor(options = {}) {
    this.name = 'adapter';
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
    let extraOptions = adapterOptions;
    if (customInstanceId && typeof customInstanceId === 'object') {
      extraOptions = customInstanceId;
      targetId = extraOptions.instanceId || null;
    }
    targetId = targetId || instance.generateId('adapter');

    const onEmit = (event, payload) => {
      this.instanceManager?.emitGlobalEvent?.(event, payload);
    };

    const wrapped = actions.wrapAdapter(rawAdapter, { instanceId: targetId, logger: this.logger, onEmit, ...extraOptions });

    this.instanceManager.register(targetId, {
      source: 'adapter',
      mediaType: 'adapter',
      status: 'ready',
      adapter: wrapped,
      element: wrapped.mediaElement || wrapped.element || null,
      capabilities: evaluateCapabilities(wrapped),
      name: wrapped?.name || targetId,
      dispose: () => wrapped.destroy?.(),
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

  _pruneDetachedAdapters(map) {
    for (const [id, adapter] of Array.from(map.entries())) {
      const element = adapter?.mediaElement || adapter?.element;
      if (typeof element?.isConnected !== 'undefined' && !element.isConnected) {
        this.instanceManager.unregisterInstance(id);
        map.delete(id);
      }
    }
  }

  resolve(target) {
    const descriptor = normalizeTarget(target);
    const map = this.adaptersMap;

    if (descriptor.element) {
      const claim = dom.getAdapterClaim(descriptor.element);
      if (claim?.instanceId && map.has(claim.instanceId)) {
        return { instance: map.get(claim.instanceId), instanceId: claim.instanceId };
      }
    }

    if (descriptor.id) {
      if (map.has(descriptor.id)) {
        return { instance: map.get(descriptor.id), instanceId: descriptor.id };
      }
      const taggedIds = this.instanceManager?.tagManager?.getByTag(descriptor.id) || [];
      const matched = taggedIds.filter(id => map.has(id));
      if (matched.length === 1) {
        return { instance: map.get(matched[0]), instanceId: matched[0] };
      }
      if (matched.length > 1) {
        return { ambiguous: true, count: matched.length };
      }
      return null;
    }

    if (descriptor.kind === 'default' && map.size > 0) {
      this._pruneDetachedAdapters(map);
      if (map.size === 0) return null;
      if (map.size > 1) {
        return { ambiguous: true, count: map.size };
      }
      const [onlyId, onlyAdapter] = Array.from(map.entries())[0];
      return { instance: onlyAdapter, instanceId: onlyId };
    }

    return null;
  }

  inspect(target) {
    const resolved = this.resolve(target);
    if (!resolved || resolved.ambiguous || !resolved.instance) {
      return null;
    }
    return { state: readSnapshot(resolved.instance), capabilities: evaluateCapabilities(resolved.instance) };
  }

  async execute(command) {
    const action = command?.action;
    const resolved = command?.resolved || this.resolve(command?.target);
    if (!resolved) {
      return fail(ERROR_CODE.INSTANCE_NOT_FOUND, `Adapter target '${command?.target || 'default'}' not found`, { action });
    }
    if (resolved.ambiguous) {
      return fail(
        ERROR_CODE.INVALID_ARGUMENT,
        `Multiple medias detected (${resolved.count}); target (instanceId, tag, selector, element, or 'all') is required for command '${action}'`,
        { action },
      );
    }

    const instanceId = resolved.instanceId || 'adapter';
    if (this.logger?.scope) {
      this.logger.scope('action').log(`(AdapterDriver) Executing '${action}' via Adapter [${resolved.instance?.name || instanceId}]`, { payload: command?.value, instanceId });
    }

    return actions.run(
      resolved.instance,
      {
        id: command?.commandId ?? null,
        action,
        ...(command?.value !== undefined ? { value: command.value } : {}),
        target: instanceId,
        source: command?.source || 'sdk',
        validated: Boolean(command?.validated),
      },
      this.logger,
    );
  }

  destroy() {
    this.unregister();
  }
}
