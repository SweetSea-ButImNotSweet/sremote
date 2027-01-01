import { actions } from '../actions/action-engine.js';
import { dom } from '../dom/dom-hunter.js';
import { captureMediaSnapshot as readSnapshot, evaluateCapabilities, events } from '../events/index.js';
import { instance } from '../instance-manager.js';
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

    if (['play', 'toggle', 'seek', 'seekTo', 'seekToLive', 'stop'].includes(action) && !dom.hasSource(resolved.instance)) {
      return fail(ERROR_CODE.NO_MEDIA_SOURCE, `DOM media element has no source for '${action}'`, { action });
    }

    return actions.run(resolved.instance, { ...command, target: resolved.targetKey, source: command?.source || 'sdk' }, this.logger);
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
