import { actions, ERROR_CODE, fail } from '@sremote/shared/public';
import { evaluateCapabilities, instance, readSnapshot, resolveTarget } from '@sremote/shared/internal';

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

  _resolveAdapter(target) {
    this._pruneDetachedAdapters(this.adaptersMap);
    const resolved = resolveTarget(target, { instanceManager: this.instanceManager, scanDOM: false });
    return resolved?.source === 'adapter' || resolved?.ambiguous ? resolved : null;
  }

  has(target) {
    if (!target) return false;
    const resolved = this._resolveAdapter(target);
    return Boolean(resolved && !resolved.ambiguous);
  }

  get(target) {
    if (target) {
      const resolved = this._resolveAdapter(target);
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
      const resolved = this._resolveAdapter(target);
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

  inspect(targetOrResolved) {
    const resolved = targetOrResolved?.instance ? targetOrResolved : this._resolveAdapter(targetOrResolved);
    if (!resolved || resolved.ambiguous || !resolved.instance) {
      return null;
    }
    return { state: readSnapshot(resolved.instance), capabilities: evaluateCapabilities(resolved.instance) };
  }

  async execute(command) {
    const action = command?.action;
    const resolved = command?.resolved || this._resolveAdapter(command?.target);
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
