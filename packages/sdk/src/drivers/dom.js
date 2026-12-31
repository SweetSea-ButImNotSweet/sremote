import { actions, ERROR_CODE, fail } from '@sremote/shared/public';
import { dom, evaluateCapabilities, events, instance, normalizeTarget, readSnapshot } from '@sremote/shared/internal';

export class DomDriver {
  constructor(options = {}) {
    this.name = 'dom';
    this.enabled = options.enabled !== false;
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;
    this.instanceManager = options.instanceManager || instance.createManager({ ns: 'sremote:', logger: this.logger });

    this.trackedMediaElements = new WeakSet();
    this._unbindFns = new Set();

    if (this.enabled && options.autoTrack !== false && typeof document !== 'undefined') {
      this.initDomAutoTracking();
    }
  }

  get lastActiveTarget() {
    return this.instanceManager.currentActiveInstanceId;
  }

  initDomAutoTracking() {
    this._mediaWatcher = dom.watch(
      mediaElement => {
        this.trackMediaElement(mediaElement);
      },
      { doc: typeof document !== 'undefined' ? document : null },
    );
  }

  trackMediaElement(mediaElement) {
    if (!this.enabled || !mediaElement || this.trackedMediaElements.has(mediaElement)) return;
    if (dom.getAdapterClaim(mediaElement)) return;

    this.trackedMediaElements.add(mediaElement);
    const mediaType = mediaElement.tagName ? mediaElement.tagName.toLowerCase() : 'video';
    this.instanceManager.register(mediaElement, { source: 'dom', mediaType, element: mediaElement, status: 'ready' });
    if (this.logger?.debug) {
      this.logger.debug('DOM auto-tracking attached to media element:', mediaElement);
    }

    const unbind = events.bind(
      mediaElement,
      (eventName, payload) => {
        this.instanceManager?.emitGlobalEvent?.(eventName, payload);
      },
      { target: mediaElement, element: mediaElement, source: 'dom' },
    );
    if (typeof unbind === 'function') {
      this._unbindFns.add(unbind);
    }
  }

  list() {
    if (!this.enabled) return [];
    if (typeof document !== 'undefined') {
      const mediaElements = dom.findAll();
      for (const element of mediaElements) {
        if (!dom.getAdapterClaim(element) && !this.instanceManager.has(element)) {
          this.instanceManager.register(element, { source: 'dom', mediaType: element.tagName ? element.tagName.toLowerCase() : 'video', element, status: 'ready' });
        }
      }
    }
    return this.instanceManager.list({ source: 'dom' });
  }

  _findElementByTagOrId(target) {
    if (typeof target !== 'string') return null;
    const trimmed = target.trim();
    if (!trimmed) return null;

    const taggedKeys = this.instanceManager?.tagManager?.getByTag(trimmed) || [];
    for (const key of taggedKeys) {
      const entry = this.instanceManager.instances.get(key);
      if (entry?.source === 'dom' && entry?.element) {
        return dom.resolve(entry.element);
      }
    }

    if (typeof document !== 'undefined') {
      const byId = typeof document.getElementById === 'function' ? document.getElementById(trimmed) : null;
      if (byId) return dom.resolve(byId);
    }

    return null;
  }

  resolve(target) {
    if (!this.enabled) return null;
    const descriptor = normalizeTarget(target);

    if (descriptor.kind === 'default' && typeof document !== 'undefined') {
      const unclaimedMedia = dom.findAll().filter(element => !dom.getAdapterClaim(element));
      if (unclaimedMedia.length > 1) {
        return { ambiguous: true, count: unclaimedMedia.length };
      }
      const element = dom.resolve(null);
      if (!element || dom.getAdapterClaim(element)) return null;
      return { instance: element, targetKey: element };
    }

    let element = null;
    if (descriptor.element) {
      element = dom.resolve(descriptor.element);
    } else if (descriptor.kind === 'tag' && descriptor.tag) {
      element = this._findElementByTagOrId(descriptor.tag);
    }

    if (!element || dom.getAdapterClaim(element)) {
      return null;
    }

    return { instance: element, targetKey: element };
  }

  inspect(target) {
    if (!this.enabled) return null;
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
      return fail(ERROR_CODE.NO_MEDIA_FOUND, `No DOM media element found for target '${command?.target || 'default'}'`, { action });
    }
    if (resolved.ambiguous) {
      return fail(ERROR_CODE.INVALID_ARGUMENT, `Multiple medias detected (${resolved.count}); target (element, tag, selector, or 'all') is required for command '${action}'`, {
        action,
      });
    }

    if (['play', 'toggle', 'seek', 'seekTo', 'seekToLive', 'stop'].includes(action) && !dom.hasSource(resolved.instance)) {
      return fail(ERROR_CODE.NO_MEDIA_SOURCE, `DOM media element has no source for '${action}'`, { action });
    }

    if (this.logger?.scope) {
      const tagName = resolved.instance?.tagName ? resolved.instance.tagName.toLowerCase() : 'element';
      this.logger.scope('action').log(`(DomDriver) Executing '${action}' via In-Page DOM <${tagName}>`, { payload: command?.value });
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
    if (this._mediaWatcher) {
      try {
        this._mediaWatcher.disconnect();
      } catch {}
      this._mediaWatcher = null;
    }
    for (const unbind of this._unbindFns) {
      try {
        unbind();
      } catch {}
    }
    this._unbindFns.clear();
  }
}
