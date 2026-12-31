import { ERROR_CODE } from '@sremote/shared/public';
import { createEventBus, dom, evaluateCapabilities, events, instance, readSnapshot, toEvent } from '@sremote/shared/internal';
import { executeResolvedTarget } from './exec-helper.js';

export class DomDriver {
  constructor(options = {}) {
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;

    this.instanceManager = options.instanceManager || instance.createManager({ ns: 'sremote:', logger: this.logger });

    this._eventBus = options.eventBus || createEventBus({ logger: this.logger });

    this._unbindInstanceManager = null;
    if (this.instanceManager?.on) {
      this._unbindInstanceManager = this.instanceManager.on('*', payload => {
        const event = payload?.event;
        if (event) {
          this.emit(event, payload);
        }
      });
    }

    this.trackedMediaElements = new WeakSet();
    this._elementIdMap = new WeakMap();
    this._unbindFns = new Set();
    this.treatAlmostEndAsEnd = Boolean(options.treatAlmostEndAsEnd);

    // Auto-discover existing media in document when enabled
    if (options.autoTrack !== false && typeof document !== 'undefined') {
      this.initDomAutoTracking();
    }
  }

  get lastActiveInstanceId() {
    return this.instanceManager.currentActiveInstanceId;
  }

  initDomAutoTracking() {
    this._mediaWatcher = dom.watch(
      mediaEl => {
        this.trackMediaElement(mediaEl);
      },
      { doc: typeof document !== 'undefined' ? document : null },
    );
  }

  _getOrAssignElementId(mediaEl) {
    if (!mediaEl) return 'dom-media';
    const explicitId = mediaEl.getAttribute?.('data-sremote-id') || mediaEl.id;
    if (explicitId) return explicitId;
    let assignedId = this._elementIdMap.get(mediaEl);
    if (!assignedId) {
      assignedId = instance.generateId('dom_media');
      this._elementIdMap.set(mediaEl, assignedId);
    }
    return assignedId;
  }

  trackMediaElement(mediaEl) {
    if (!mediaEl || this.trackedMediaElements.has(mediaEl)) return;

    if (dom.getAdapterClaim(mediaEl)) {
      return;
    }

    this.trackedMediaElements.add(mediaEl);
    const instId = this._getOrAssignElementId(mediaEl);
    const mediaType = mediaEl.tagName ? mediaEl.tagName.toLowerCase() : 'video';
    this.instanceManager.register(instId, { source: 'dom', mediaType, element: mediaEl, status: 'ready' });
    if (this.logger?.debug) {
      this.logger.debug(`DOM auto-tracking attached to media element:`, mediaEl, `(id: ${instId})`);
    }

    const unbind = events.bind(
      mediaEl,
      (evtName, payload) => {
        this.emit(evtName, payload);
      },
      { instanceId: instId, source: 'dom', treatAlmostEndAsEnd: this.treatAlmostEndAsEnd },
    );
    if (typeof unbind === 'function') {
      this._unbindFns.add(unbind);
    }
  }

  tag(target, tagName) {
    return Boolean(this.instanceManager.tagManager?.tag(target, tagName));
  }

  untag(tagName, target = null) {
    return Boolean(this.instanceManager.tagManager?.untag(tagName, target));
  }

  getByTag(tagName) {
    const ids = this.instanceManager.tagManager?.getByTag(tagName) || [];
    return ids.map(id => this.instanceManager.toInfo(id)).filter(item => item && item.source === 'dom');
  }

  list() {
    if (typeof document !== 'undefined') {
      const mediaElements = dom.findAll();
      for (const el of mediaElements) {
        if (!dom.getAdapterClaim(el)) {
          const id = this._getOrAssignElementId(el);
          if (!this.instanceManager.has(id)) {
            this.instanceManager.register(id, { source: 'dom', mediaType: el.tagName ? el.tagName.toLowerCase() : 'video', element: el, status: 'ready' });
          }
        }
      }
    }
    return this.instanceManager.list({ source: 'dom' });
  }

  _findElementByIdOrTag(target) {
    if (typeof target !== 'string') return null;
    const trimmed = target.trim();
    if (!trimmed) return null;

    if (this.instanceManager?.has(trimmed)) {
      const info = this.instanceManager.toInfo(trimmed);
      if (info?.source === 'dom') {
        const entry = this.instanceManager.instances.get(trimmed);
        if (entry?.element) return dom.resolve(entry.element);
      }
    }

    const taggedIds = this.instanceManager?.tagManager?.getByTag(trimmed) || [];
    for (const id of taggedIds) {
      const entry = this.instanceManager.instances.get(id);
      if (entry?.source === 'dom' && entry?.element) {
        return dom.resolve(entry.element);
      }
    }

    if (typeof document !== 'undefined') {
      const byId = typeof document.getElementById === 'function' ? document.getElementById(trimmed) : null;
      if (byId) return dom.resolve(byId);
      try {
        const byAttr = document.querySelector(`[data-sremote-id="${trimmed}"]`);
        if (byAttr) return dom.resolve(byAttr);
      } catch {}
    }

    return null;
  }

  _resolveMediaTarget(target) {
    if (target && typeof target === 'object' && target.nodeType === 1) {
      return dom.resolve(target);
    }
    if (typeof target === 'string') {
      const trimmed = target.trim();
      if (!trimmed) return dom.resolve(null);
      const isSelector = trimmed.startsWith('#') || trimmed.startsWith('.') || trimmed.includes('[') || trimmed.includes(' ');
      if (!isSelector) {
        return this._findElementByIdOrTag(trimmed);
      }
    }
    return dom.resolve(target);
  }

  resolveTarget(target) {
    if (!target && typeof document !== 'undefined') {
      const allMedia = dom.findAll();
      if (allMedia.length > 1) {
        return { ambiguous: true, count: allMedia.length };
      }
    }
    const el = this._resolveMediaTarget(target);
    if (el) {
      const instanceId = this._getOrAssignElementId(el);
      return { instance: el, instanceId };
    }
    return null;
  }

  /**
   * Unified Driver Execution Contract
   * @param {string} actionName - Canonical or alias action name
   * @param {*} payload - Action parameter/payload
   * @param {Object} context - Execution context { targetId, passkey, source, timestamp }
   * @returns {Promise<import('@sremote/shared/public').SRemoteActionResult>}
   */
  async execute(actionName, payload, context = {}) {
    return executeResolvedTarget(this, actionName, payload, context, {
      notFoundCode: ERROR_CODE.NO_MEDIA_FOUND,
      notFoundMessage: target => `No DOM media element found for target '${target || 'default'}'`,
      getInstanceId: resolved => this._getOrAssignElementId(resolved.instance),
      formatLog: (canonical, resolved, instId) => {
        const tagName = resolved.instance?.tagName ? resolved.instance.tagName.toLowerCase() : 'element';
        return `(DomDriver) Executing '${canonical}' via In-Page DOM <${tagName}> [${instId}]`;
      },
    });
  }

  _resolveSingleElement(target) {
    if (!target && typeof document !== 'undefined' && dom.findAll().length > 1) {
      return null;
    }
    return this._resolveMediaTarget(target);
  }

  status(target) {
    const el = this._resolveSingleElement(target);
    if (!el) return null;
    return readSnapshot(el);
  }

  capabilities(target) {
    const el = this._resolveSingleElement(target);
    if (!el) return null;
    return evaluateCapabilities(el);
  }

  on(event, callback, keyOrOptions) {
    return this._eventBus.on(event, callback, keyOrOptions);
  }

  off(event, callback) {
    return this._eventBus.off(event, callback);
  }

  emit(event, payload) {
    const ev = toEvent(event, payload);
    this._eventBus.emit(ev.event, ev);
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
    if (typeof this._unbindInstanceManager === 'function') {
      try {
        this._unbindInstanceManager();
      } catch {}
      this._unbindInstanceManager = null;
    }
    this._unbindFns.clear();
    this._eventBus.destroy();
  }
}
