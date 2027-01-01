import { TIMEUPDATE_LOG_THROTTLE_MS } from './events/constants.js';
import { EventBus } from './events/event-bus.js';
import { toEvent } from './events/event-factory.js';
import { readSnapshot } from './events/snapshot.js';
import { evaluateCapabilities } from './events/validator.js';
import { createLogger, LOG_LEVELS } from './logger.js';
import { TagManager } from './tag-manager.js';

/**
 * Generates an internal ephemeral channel token for non-DOM transport routing.
 * @param {string} [prefix='ch']
 * @returns {string}
 */
export function generateInstanceId(prefix = 'ch') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Registry and lifecycle coordinator for SRemote instances, keyed by Element,
 * Adapter object, or internal channel token.
 */
export class InstanceManager {
  instances = new Map();
  channelMap = new Map();
  elementToKeyMap = new WeakMap();

  #ns;
  #log;
  #eventLogger;
  #currentActiveKey = null;
  #lastAcceptedData = null;
  #lastStateData = null;
  #lastTimeupdateLogTime = 0;

  /**
   * @param {Object} [options={}]
   * @param {string} [options.ns='sremote:'] - Namespace prefix for event stripping
   * @param {Object} [options.logger] - Custom logger methods
   */
  constructor(options = {}) {
    const { ns = 'sremote:', logger = {} } = options;
    this.#ns = ns;
    this.#log = typeof logger?.log === 'function' ? logger.log : () => {};
    const warn = typeof logger?.warn === 'function' ? logger.warn : typeof console !== 'undefined' ? console.warn.bind(console) : () => {};

    this.#eventLogger = createLogger({
      prefix: 'event',
      getLevel: typeof logger?.level === 'number' ? () => logger.level : typeof logger?.getLevel === 'function' ? logger.getLevel : undefined,
      defaultLevel: typeof logger?.level === 'number' ? logger.level : LOG_LEVELS.ERROR,
    });

    this.tagManager = new TagManager({ instances: this.instances, elementToKeyMap: this.elementToKeyMap });
    this.eventBus = new EventBus({
      logger: { warn },
      onSubscribe: ({ event, handler }) => this.#replayStickyEvent(event, handler),
    });
  }

  get currentActiveInstanceId() {
    return this.#currentActiveKey;
  }

  set currentActiveInstanceId(key) {
    this.#currentActiveKey = key;
  }

  getLatestActiveKey() {
    if (this.instances.size === 1) {
      this.#currentActiveKey = Array.from(this.instances.keys())[0];
      return this.#currentActiveKey;
    }

    if (this.#currentActiveKey && this.instances.has(this.#currentActiveKey)) {
      return this.#currentActiveKey;
    }

    let latestKey = null;
    let latestTime = -1;
    for (const [key, item] of this.instances.entries()) {
      const seen = item.lastSeen || 0;
      if (seen > latestTime) {
        latestTime = seen;
        latestKey = key;
      }
    }
    this.#currentActiveKey = latestKey || Array.from(this.instances.keys())[this.instances.size - 1] || null;
    return this.#currentActiveKey;
  }

  #replayStickyEvent(event, handler) {
    if ((event === 'accept' || event === '*') && this.#lastAcceptedData && this.instances.has(this.#lastAcceptedData.target)) {
      const replayPayload = event === '*' ? { ...this.#lastAcceptedData, event: 'accept' } : this.#lastAcceptedData;
      setTimeout(() => {
        try {
          handler(replayPayload);
        } catch {}
      }, 0);
    }

    if (event === 'state' && this.#lastStateData && this.instances.has(this.#lastStateData.target)) {
      const replayPayload = { ...this.#lastStateData, event: 'state' };
      setTimeout(() => {
        try {
          handler(replayPayload);
        } catch {}
      }, 0);
    }
  }

  emitGlobalEvent(event, payload = {}) {
    const rawEvent = String(event || '').toLowerCase();
    const prefix = this.#ns ? String(this.#ns).toLowerCase() : 'sremote:';
    const stripped = rawEvent.startsWith(prefix) ? rawEvent.slice(prefix.length) : rawEvent;
    const isReadyEvent = payload && typeof payload === 'object' && typeof payload.eventId === 'number' && 'causedBy' in payload && payload.event === stripped;
    const normalizedPayload = isReadyEvent ? payload : toEvent(stripped, payload);
    const eventName = normalizedPayload.event;

    const now = Date.now();
    const shouldLog = eventName !== 'timeupdate' || now - this.#lastTimeupdateLogTime >= TIMEUPDATE_LOG_THROTTLE_MS;
    if (eventName === 'timeupdate' && shouldLog) {
      this.#lastTimeupdateLogTime = now;
    }

    if (shouldLog) {
      if (normalizedPayload?.mediaType === 'adapter' || normalizedPayload?.source === 'adapter' || normalizedPayload?.source === 'adapter-dom-fallback') {
        const sourceTag = normalizedPayload.source || 'adapter';
        this.#eventLogger.debug(`Adapter emit (${sourceTag}) -> ${eventName}`, normalizedPayload);
      } else {
        this.#eventLogger.debug(`Dispatched -> ${eventName}`, normalizedPayload);
      }
    }

    if ((eventName === 'accept' || rawEvent === 'accept') && normalizedPayload?.target) {
      this.#lastAcceptedData = normalizedPayload;
    } else if ((eventName === 'disconnect' || rawEvent === 'disconnect') && normalizedPayload?.target && this.#lastAcceptedData?.target === normalizedPayload.target) {
      this.#lastAcceptedData = null;
      this.#lastStateData = null;
    }

    if (normalizedPayload?.state) {
      this.#lastStateData = { ...normalizedPayload, event: eventName };
    }

    this.eventBus.emit(eventName, normalizedPayload);
  }

  on(event, handler, keyOrOptions = null) {
    return this.eventBus.on(event, handler, keyOrOptions);
  }

  off(event, handler) {
    return this.eventBus.off(event, handler);
  }

  #resolveKey(targetKey) {
    if (!targetKey) return null;
    if (this.instances.has(targetKey)) return targetKey;
    if (typeof targetKey === 'string' && this.channelMap.has(targetKey)) return this.channelMap.get(targetKey);
    if (typeof targetKey === 'object' && targetKey.nodeType === 1 && this.elementToKeyMap.has(targetKey)) {
      return this.elementToKeyMap.get(targetKey);
    }
    return null;
  }

  register(targetKey, entry = {}) {
    const key = targetKey ?? entry.element ?? entry.adapter ?? entry.channelToken;
    if (!key) return null;

    const existing = this.instances.get(key) || {};
    const element = entry.element ?? entry.mediaElement ?? entry.iframeEl ?? existing.element ?? (key?.nodeType === 1 ? key : null);
    const dispose = typeof entry.dispose === 'function' ? entry.dispose : existing.dispose || null;
    const isAdapter = entry.source === 'adapter' || Boolean(entry.isAdapter ?? existing.isAdapter);
    const isTopMedia = entry.source === 'dom' || Boolean(entry.isTopMedia ?? existing.isTopMedia);
    const source = entry.source || (isAdapter ? 'adapter' : isTopMedia ? 'dom' : 'iframe');
    const mediaType = entry.mediaType || existing.mediaType || (isAdapter ? 'adapter' : 'video');
    const channelToken = entry.channelToken || existing.channelToken || (typeof key === 'string' ? key : null);

    const merged = {
      ...existing,
      ...entry,
      target: entry.adapter || element || key,
      source,
      mediaType,
      status: entry.status || existing.status || 'ready',
      element,
      channelToken,
      dispose,
      note: entry.note !== undefined ? String(entry.note) : existing.note || '',
      isAdapter,
      isTopMedia,
      lastSeen: entry.lastSeen ?? Date.now(),
    };

    this.instances.set(key, merged);
    if (channelToken) {
      this.channelMap.set(channelToken, key);
    }
    if (element?.nodeType === 1) {
      this.elementToKeyMap.set(element, key);
      this.tagManager.syncElement(key, element);
    }
    return merged;
  }

  has(target) {
    return Boolean(this.#resolveKey(target));
  }

  setNote(target, note) {
    const key = this.resolve(target) || this.#resolveKey(target);
    const item = key ? this.instances.get(key) : null;
    if (!item) return false;
    item.note = String(note);
    return true;
  }

  updateState(target, state, _options = {}) {
    const key = this.#resolveKey(target) || this.resolve(target);
    const item = key ? this.instances.get(key) : null;
    if (!item) return false;
    item.state = state;
    item.lastSeen = Date.now();
    return true;
  }

  toInfo(targetKey, info = this.instances.get(targetKey)) {
    if (!targetKey || !info) return null;
    const source = info.source || (info.isAdapter ? 'adapter' : info.isTopMedia ? 'dom' : 'iframe');
    const element = info.element ?? info.mediaElement ?? info.iframeEl ?? null;
    let mediaState = info.state || null;
    let capabilities = info.capabilities || null;

    if (source === 'adapter' && info.adapter) {
      mediaState = readSnapshot(info.adapter);
      capabilities = evaluateCapabilities(info.adapter);
    } else if (source === 'dom' && element) {
      mediaState = readSnapshot(element);
      capabilities = evaluateCapabilities(element);
    } else if (!capabilities) {
      capabilities = { ...evaluateCapabilities(null), hasNative: Boolean(info.mediaType === 'video' || info.mediaType === 'audio') };
    }

    const status = info.fsm?.transportState ? (info.fsm.transportState === 'CONNECTED' ? 'ready' : String(info.fsm.transportState).toLowerCase()) : info.status || 'ready';

    return {
      target: info.adapter || element || targetKey,
      element,
      source,
      mediaType: info.mediaType,
      status,
      mediaState,
      capabilities,
      tags: this.tagManager?.getTags(targetKey) || [],
      note: info.note || '',
      ...(info.location !== undefined ? { location: info.location } : {}),
      ...(info.origin !== undefined ? { origin: info.origin } : {}),
      ...(info.lastSeen !== undefined ? { lastSeen: info.lastSeen } : {}),
      ...(info.name ? { name: info.name } : {}),
    };
  }

  list(filter = null) {
    const sourceFilter = filter?.source || null;
    const output = [];
    for (const [key, info] of this.instances.entries()) {
      const entrySource = info.source || (info.isAdapter ? 'adapter' : info.isTopMedia ? 'dom' : 'iframe');
      if (sourceFilter && entrySource !== sourceFilter) continue;
      output.push(this.toInfo(key, info));
    }
    return output;
  }

  resolve(target) {
    if (!target) {
      return this.instances.size === 1 ? Array.from(this.instances.keys())[0] : null;
    }
    const direct = this.#resolveKey(target);
    if (direct) return direct;
    const matched = this.tagManager?.resolve(target) || [];
    return matched[0] || null;
  }

  #cleanupMaps(key, item) {
    if (item?.channelToken) {
      this.channelMap.delete(item.channelToken);
    }
    if (item?.element?.nodeType === 1) {
      this.elementToKeyMap.delete(item.element);
    }
    this.tagManager.cleanupInstance(key);
    if (this.#currentActiveKey === key) {
      this.#currentActiveKey = null;
    }
  }

  #disposeEntry(item) {
    if (typeof item?.dispose !== 'function') return;
    try {
      item.dispose();
    } catch {}
  }

  #evictEntry(key, item) {
    this.instances.delete(key);
    this.#cleanupMaps(key, item);
    this.#disposeEntry(item);
  }

  unregisterInstance(target) {
    const key = this.#resolveKey(target) || this.resolve(target);
    const item = key ? this.instances.get(key) : null;
    if (!item) return false;
    this.#evictEntry(key, item);
    return true;
  }

  removeInstance(target, reason = 'disconnected') {
    const key = this.#resolveKey(target) || this.resolve(target);
    const item = key ? this.instances.get(key) : null;
    if (!item) return;
    this.#log(`%c[SRemote:lifecycle] Instance removed (reason: ${reason})`, 'color: #ef4444; font-weight: bold;');
    try {
      item.port?.close();
    } catch {}
    this.#evictEntry(key, item);
    this.emitGlobalEvent('disconnect', { target: item.target, element: item.element, reason, event: 'disconnect' });
  }

  destroy() {
    for (const [key, item] of Array.from(this.instances.entries())) {
      this.#evictEntry(key, item);
    }
    this.channelMap.clear();
    this.eventBus?.destroy?.();
  }
}
