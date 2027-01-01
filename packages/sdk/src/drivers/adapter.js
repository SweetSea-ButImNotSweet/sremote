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
    for (const [key, entry] of this.instanceManager.instances.entries()) {
      if (entry.source === 'adapter' && entry.adapter) {
        map.set(key, entry.adapter);
      }
    }
    return map;
  }

  isAvailable() {
    return this.adaptersMap.size > 0;
  }

  has(target) {
    if (!target) return false;
    const resolved = this.resolve(target);
    return Boolean(resolved && !resolved.ambiguous);
  }

  get(target) {
    if (target) {
      const resolved = this.resolve(target);
      return resolved && !resolved.ambiguous ? resolved.instance : null;
    }
    if (this.adaptersMap.size === 1) return Array.from(this.adaptersMap.values())[0] || null;
    return null;
  }

  list() {
    return this.instanceManager.list({ source: 'adapter' });
  }

  register(rawAdapter, optionsOrTag = {}) {
    if (!rawAdapter || typeof rawAdapter !== 'object') return null;

    const opts = typeof optionsOrTag === 'string' ? { tag: optionsOrTag } : optionsOrTag || {};
    const resolvedTag = opts.tag ?? opts.name;
    const onEmit = (event, payload) => {
      this.instanceManager?.emitGlobalEvent?.(event, payload);
    };

    const wrapped = actions.wrapAdapter(rawAdapter, { logger: this.logger, onEmit, ...opts });
    const adapterName = wrapped?.name || 'adapter';

    this.instanceManager.register(rawAdapter, {
      source: 'adapter',
      mediaType: 'adapter',
      status: 'ready',
      adapter: wrapped,
      rawAdapter,
      element: wrapped.mediaElement || wrapped.element || null,
      capabilities: evaluateCapabilities(wrapped),
      name: adapterName,
      dispose: () => wrapped.destroy?.(),
    });

    if (resolvedTag) {
      this.instanceManager.tagManager?.tag(rawAdapter, resolvedTag);
    }

    if (this.logger?.scope) {
      this.logger.scope('adapter').log(`Registered Adapter [${adapterName}]`);
    }

    return rawAdapter;
  }

  unregister(target) {
    if (target) {
      const resolved = this.resolve(target);
      const key = resolved && !resolved.ambiguous ? resolved.targetKey : target;
      return this.instanceManager.unregisterInstance(key);
    }
    for (const key of Array.from(this.adaptersMap.keys())) {
      this.instanceManager.unregisterInstance(key);
    }
    return true;
  }

  _pruneDetachedAdapters(map) {
    for (const [key, adapter] of Array.from(map.entries())) {
      const element = adapter?.mediaElement || adapter?.element;
      if (typeof element?.isConnected !== 'undefined' && !element.isConnected) {
        this.instanceManager.unregisterInstance(key);
        map.delete(key);
      }
    }
  }

  resolve(target) {
    const descriptor = normalizeTarget(target);
    const map = this.adaptersMap;

    if (descriptor.adapter) {
      if (map.has(descriptor.adapter)) {
        return { instance: map.get(descriptor.adapter), targetKey: descriptor.adapter };
      }
      for (const [key, adapter] of map.entries()) {
        if (adapter === descriptor.adapter) {
          return { instance: adapter, targetKey: key };
        }
      }
    }

    if (descriptor.element) {
      const claim = dom.getAdapterClaim(descriptor.element);
      if (claim?.adapter) {
        for (const [key, adapter] of map.entries()) {
          if (key === claim.adapter || adapter === claim.adapter || Object.getPrototypeOf(adapter) === claim.adapter) {
            return { instance: adapter, targetKey: key };
          }
        }
      }
    }

    if (descriptor.tag) {
      const taggedKeys = this.instanceManager?.tagManager?.getByTag(descriptor.tag) || [];
      const matched = taggedKeys.filter(key => map.has(key));
      if (matched.length === 1) {
        return { instance: map.get(matched[0]), targetKey: matched[0] };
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
      const [onlyKey, onlyAdapter] = Array.from(map.entries())[0];
      return { instance: onlyAdapter, targetKey: onlyKey };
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
      return fail(ERROR_CODE.INVALID_ARGUMENT, `Multiple medias detected (${resolved.count}); target (element, tag, selector, or 'all') is required for command '${action}'`, {
        action,
      });
    }

    if (this.logger?.scope) {
      this.logger.scope('action').log(`(AdapterDriver) Executing '${action}' via Adapter [${resolved.instance?.name || 'adapter'}]`, { payload: command?.value });
    }

    return actions.run(
      resolved.instance,
      {
        id: command?.commandId ?? null,
        action,
        ...(command?.value !== undefined ? { value: command.value } : {}),
        target: resolved.targetKey,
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
