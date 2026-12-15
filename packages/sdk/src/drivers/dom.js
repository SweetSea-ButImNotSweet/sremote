import { dom, state, capabilities, actions, events, instance, createCanonicalEventBus, normalizeIngressEvent, ERROR_CODE, fail } from '@sremote/shared';

export class DomDriver {
  constructor(options = {}) {
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;

    this.instanceManager =
      options.instanceManager ||
      instance.createManager({ ns: 'sremote:', logger: this.logger, getIframeCount: () => (typeof document !== 'undefined' ? document.querySelectorAll('iframe').length : 0) });

    this._eventBus = options.eventBus || createCanonicalEventBus({ defaultDialect: options.eventDialect || 'html5', logger: this.logger });

    if (this.instanceManager?.on) {
      this.instanceManager.on('*', payload => {
        const event = payload?.canonicalEvent || payload?.event;
        if (event) {
          this.emit(event, payload);
        }
      });
    }

    this.trackedMediaElements = new WeakSet();
    this.treatAlmostEndAsEnd = Boolean(options.treatAlmostEndAsEnd);

    // Auto-discover existing media in document
    if (typeof document !== 'undefined') {
      this.initDomAutoTracking();
    }
  }

  getPasskey(key) {
    return key || this.options.passkey || null;
  }

  get lastActiveInstanceId() {
    return this.instanceManager.currentActiveInstanceId;
  }

  set lastActiveInstanceId(id) {
    this.instanceManager.setCurrentActiveInstanceId(id);
  }

  initDomAutoTracking() {
    this._mediaWatcher = dom.watch(
      mediaEl => {
        this.trackMediaElement(mediaEl);
      },
      { doc: typeof document !== 'undefined' ? document : null },
    );
  }

  trackMediaElement(mediaEl) {
    if (!mediaEl || this.trackedMediaElements.has(mediaEl)) return;

    try {
      if (mediaEl[Symbol.for('__sremote_adapter__')]) {
        return;
      }
    } catch {}

    this.trackedMediaElements.add(mediaEl);
    const instId = mediaEl.id || mediaEl.getAttribute('data-sremote-id') || 'dom-media';
    this.instanceManager.tagManager?.syncElement(instId, mediaEl);
    if (this.logger?.debug) {
      this.logger.debug(`DOM auto-tracking attached to media element:`, mediaEl, `(id: ${instId})`);
    }

    events.bind(
      mediaEl,
      (evtName, payload) => {
        this.emit(evtName, payload);
      },
      { instanceId: instId, source: 'dom', treatAlmostEndAsEnd: this.treatAlmostEndAsEnd },
    );
  }

  tag(target, tagName) {
    return Boolean(this.instanceManager.tagManager?.tag(target, tagName));
  }

  untag(tagName, target = null) {
    return Boolean(this.instanceManager.tagManager?.untag(tagName, target));
  }

  getByTag(tagName) {
    const ids = this.instanceManager.tagManager?.getByTag(tagName) || [];
    return this.list().filter(item => ids.includes(item.instanceId));
  }

  list() {
    const list = [];
    if (typeof document !== 'undefined') {
      const mediaElements = dom.findAll();
      for (const el of mediaElements) {
        const id = el.id || el.getAttribute('data-sremote-id') || 'dom-media';
        const mediaState = state.get(el);
        list.push({
          instanceId: id,
          tags: this.instanceManager.tagManager?.getTags(id) || [],
          mediaType: el.tagName ? el.tagName.toLowerCase() : 'video',
          capabilities: capabilities.get(el),
          status: 'ready',
          state: mediaState,
          source: 'dom',
        });
      }
    }
    return list;
  }

  resolveMediaElement(target) {
    return dom.resolve(target);
  }

  resolveTarget(target) {
    const el = dom.resolve(target);
    if (el) return { type: 'element', instance: el };
    return null;
  }

  /**
   * Unified Driver Execution Contract
   * @param {string} actionName - Canonical or alias action name
   * @param {*} payload - Action parameter/payload
   * @param {Object} context - Execution context { targetId, passkey, source, timestamp }
   * @returns {Promise<import('@sremote/shared').SRemoteActionResult>}
   */
  async execute(actionName, payload, context = {}) {
    const target = context?.targetId ?? null;
    const resolved = this.resolveTarget(target);
    const canonical = actions.resolve(actionName) || actionName;
    if (!resolved) {
      return fail(ERROR_CODE.NO_MEDIA_FOUND, `No DOM media element found for target '${target || 'default'}'`, { action: canonical });
    }
    const instId = resolved.instance?.id || 'dom-media';
    const tagName = resolved.instance?.tagName ? resolved.instance.tagName.toLowerCase() : 'element';

    if (this.logger?.scope) {
      this.logger.scope('action').log(`(DomDriver) Executing '${canonical}' via In-Page DOM <${tagName}> [${instId}]`, { payload, instanceId: instId });
    }

    const cmdId = context?.cmdId || null;
    return actions.run(resolved.instance, canonical, payload, { cmdId, isProgrammatic: true, instanceId: instId, logger: this.logger });
  }

  async status(target) {
    const el = this.resolveMediaElement(target);
    if (!el) return null;
    return state.get(el);
  }

  async capabilities(target) {
    const el = this.resolveMediaElement(target);
    if (!el) return null;
    return capabilities.get(el);
  }

  on(event, callback, keyOrOptions) {
    return this._eventBus.on(event, callback, keyOrOptions);
  }

  off(event, callback) {
    return this._eventBus.off(event, callback);
  }

  emit(event, payload) {
    const { canonicalEvent, payload: normalized } = normalizeIngressEvent(event, payload, { sourceDialect: payload?.sourceDialect || 'html5' });
    this._eventBus.emit(canonicalEvent, normalized);
  }

  destroy() {
    if (this._mediaWatcher) {
      try {
        this._mediaWatcher.disconnect();
      } catch {}
      this._mediaWatcher = null;
    }
    this._eventBus.destroy();
  }
}
