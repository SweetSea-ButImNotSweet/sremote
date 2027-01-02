import { actions } from '../actions/action-engine.js';
import { dom } from '../dom/dom-hunter.js';
import { evaluateCapabilities, events, readSnapshot } from '../events/index.js';
import { InstanceManager } from '../instance-manager.js';
import { ERROR_CODE, fail } from '../protocol/result.js';
import { resolveTarget } from '../target-resolver.js';

/**
 * Shared DOM media driver used by SDK and userscript runtimes.
 */
export class DomDriver {
  constructor(options = {}) {
    this.name = 'dom';
    this.enabled = options.enabled !== false;
    this.options = { passkey: null, ...options };
    this.logger = options.logger || null;
    this.instanceManager = options.instanceManager || new InstanceManager({ ns: 'sremote:', logger: this.logger });

    this.trackedMediaElements = new WeakSet();
    this._unbindFns = new Map();
    this._mediaWatcher = null;
    this._isTracking = false;

    if (this.enabled && options.autoTrack !== false && typeof document !== 'undefined') {
      this.start();
    }
  }

  get isTracking() {
    return this._isTracking;
  }

  get lastActiveTarget() {
    return this.instanceManager.currentActiveInstanceId;
  }

  initDomAutoTracking() {
    this.start();
  }

  start() {
    if (!this.enabled || this._isTracking || typeof document === 'undefined') return;
    this._isTracking = true;
    this._mediaWatcher = dom.watch(mediaElement => this.trackMediaElement(mediaElement), {
      doc: typeof document !== 'undefined' ? document : null,
      onMediaRemoved: removedNode => this.#handleRemovedNode(removedNode),
    });
  }

  stop() {
    if (!this._isTracking) return;
    this._isTracking = false;
    if (this._mediaWatcher) {
      try {
        this._mediaWatcher.disconnect();
      } catch {}
      this._mediaWatcher = null;
    }
    for (const mediaElement of Array.from(this._unbindFns.keys())) {
      this.untrackMediaElement(mediaElement);
    }
  }

  #handleRemovedNode(removedNode) {
    for (const mediaElement of Array.from(this._unbindFns.keys())) {
      if (mediaElement === removedNode || removedNode.contains?.(mediaElement)) {
        this.untrackMediaElement(mediaElement);
      }
    }
  }

  trackMediaElement(mediaElement) {
    if (!this.enabled || !mediaElement || this.trackedMediaElements.has(mediaElement)) return;
    if (dom.getAdapterClaim(mediaElement)) return;

    this.trackedMediaElements.add(mediaElement);
    const mediaType = mediaElement.tagName ? mediaElement.tagName.toLowerCase() : 'video';
    const baseMetadata = { source: 'dom', mediaType, element: mediaElement, status: 'ready' };
    const metadata = typeof this.options.buildMetadata === 'function' ? this.options.buildMetadata(mediaElement, baseMetadata) : baseMetadata;
    const instanceInfo = this.instanceManager.register(mediaElement, metadata);

    if (typeof this.options.onTracked === 'function') {
      this.options.onTracked(mediaElement, instanceInfo);
    }

    if (this.logger?.debug) {
      this.logger.debug('DOM auto-tracking attached to media element:', mediaElement);
    }

    const eventSource = this.options.eventSource || 'dom';
    const unbind = events.bind(
      mediaElement,
      (eventName, payload) => {
        if (dom.getAdapterClaim(mediaElement)) {
          this.untrackMediaElement(mediaElement);
          return;
        }
        if (typeof this.options.onElementEvent === 'function') {
          this.options.onElementEvent(eventName, payload, instanceInfo, mediaElement);
        }
        this.instanceManager?.emitGlobalEvent?.(eventName, payload);
      },
      { target: mediaElement, element: mediaElement, source: eventSource, mediaType },
    );
    if (typeof unbind === 'function') {
      this._unbindFns.set(mediaElement, unbind);
    }
  }

  untrackMediaElement(mediaElement) {
    if (!mediaElement) return;
    this.trackedMediaElements.delete(mediaElement);
    const unbind = this._unbindFns.get(mediaElement);
    if (unbind) {
      try {
        unbind();
      } catch {}
      this._unbindFns.delete(mediaElement);
    }
    if (typeof this.options.onUntracked === 'function') {
      this.options.onUntracked(mediaElement);
    } else if (this.instanceManager.instances.has(mediaElement)) {
      this.instanceManager.removeInstance(mediaElement, 'dom-removed');
    }
  }

  suppressMediaElement(mediaElementOrNode) {
    if (!mediaElementOrNode) return;
    if (this._unbindFns.has(mediaElementOrNode)) {
      this.untrackMediaElement(mediaElementOrNode);
      return;
    }
    for (const mediaElement of Array.from(this._unbindFns.keys())) {
      if (mediaElement === mediaElementOrNode || mediaElementOrNode.contains?.(mediaElement)) {
        this.untrackMediaElement(mediaElement);
      }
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

  inspect(targetOrResolved) {
    if (!this.enabled) return null;
    const resolved = targetOrResolved?.instance ? targetOrResolved : resolveTarget(targetOrResolved, { instanceManager: this.instanceManager, scanDOM: this.enabled });
    if (!resolved || resolved.ambiguous || resolved.source !== 'dom' || !resolved.instance) {
      return null;
    }
    return { state: readSnapshot(resolved.instance), capabilities: evaluateCapabilities(resolved.instance) };
  }

  async execute(command) {
    const action = command?.action;
    const resolved = command?.resolved || resolveTarget(command?.target, { instanceManager: this.instanceManager, scanDOM: this.enabled });
    if (resolved?.source !== 'dom' || !resolved.instance) {
      return fail(ERROR_CODE.NO_MEDIA_FOUND, `No DOM media element found for target '${command?.target || 'default'}'`, { action });
    }

    return actions.run(resolved.instance, { ...command, target: resolved.targetKey, source: command?.source || 'sdk' }, this.logger);
  }

  destroy() {
    this.stop();
  }
}
