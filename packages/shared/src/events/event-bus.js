import { DEFAULT_EVENT_DIALECT, normalizeDialect, resolveCanonicalEvents, toDialectEvent } from './dialect.js';

const DEFAULT_PROVENANCE_CACHE_SIZE = 64;

/**
 * Canonical Event Bus with per-subscription dialect snapshots, AbortSignal cleanup,
 * bounded source-provenance deduplication, and re-entrant safe listener iteration.
 */
export class EventBus {
  #defaultDialect;
  #logger;
  #onSubscribe;
  #provenanceCacheSize;
  #buckets = new Map();
  #seenEventIds = [];
  #seenEventIdSet = new Set();

  /**
   * @param {Object} [options={}]
   * @param {'html5' | 'sremote' | 'vivid'} [options.defaultDialect='html5']
   * @param {Object | null} [options.logger=null]
   * @param {Function | null} [options.onSubscribe=null]
   * @param {number} [options.provenanceCacheSize=64]
   */
  constructor(options = {}) {
    this.#defaultDialect = normalizeDialect(options.defaultDialect || DEFAULT_EVENT_DIALECT);
    this.#logger = options.logger || null;
    this.#onSubscribe = typeof options.onSubscribe === 'function' ? options.onSubscribe : null;
    this.#provenanceCacheSize = Number.isFinite(options.provenanceCacheSize) ? options.provenanceCacheSize : DEFAULT_PROVENANCE_CACHE_SIZE;
  }

  get buckets() {
    return this.#buckets;
  }

  #recordAndCheckDuplicate(eventId) {
    if (eventId === undefined || eventId === null) return false;
    if (this.#seenEventIdSet.has(eventId)) return true;
    this.#seenEventIdSet.add(eventId);
    this.#seenEventIds.push(eventId);
    if (this.#seenEventIds.length > this.#provenanceCacheSize) {
      const oldest = this.#seenEventIds.shift();
      this.#seenEventIdSet.delete(oldest);
    }
    return false;
  }

  #normalizeEvent(event) {
    return String(event || '')
      .toLowerCase()
      .trim();
  }

  #resolveSubKeys(event, dialect) {
    const normalized = this.#normalizeEvent(event);
    const keys = new Set(resolveCanonicalEvents(normalized, dialect));
    return { normalized, keys };
  }

  #removeSubscription(subscription, targetKeys = null) {
    if (subscription.signal && subscription.onAbort) {
      try {
        subscription.signal.removeEventListener('abort', subscription.onAbort);
      } catch {}
      subscription.onAbort = null;
    }

    const keysToScan = targetKeys || this.#buckets.keys();
    for (const key of Array.from(keysToScan)) {
      const set = this.#buckets.get(key);
      if (set) {
        set.delete(subscription);
        if (set.size === 0) {
          this.#buckets.delete(key);
        }
      }
    }
  }

  on(event, handler, keyOrOptions = null) {
    if (typeof handler !== 'function') return () => {};

    const options = typeof keyOrOptions === 'object' && keyOrOptions !== null ? keyOrOptions : { key: keyOrOptions };
    const signal = options.signal || null;
    if (signal?.aborted) {
      return () => {};
    }

    const subDialect = normalizeDialect(options.dialect || this.#defaultDialect);
    const { normalized, keys } = this.#resolveSubKeys(event, subDialect);

    const subscription = { handler, dialect: subDialect, registeredEvent: normalized, key: options.key ?? null, signal, onAbort: null };

    if (signal && typeof signal.addEventListener === 'function') {
      subscription.onAbort = () => this.#removeSubscription(subscription, keys);
      signal.addEventListener('abort', subscription.onAbort, { once: true });
    }

    for (const key of keys) {
      if (!this.#buckets.has(key)) this.#buckets.set(key, new Set());
      this.#buckets.get(key).add(subscription);
    }

    if (this.#onSubscribe) {
      try {
        this.#onSubscribe({ rawEvent: normalized, event: normalized, dialect: subDialect, key: subscription.key, handler, sub: subscription });
      } catch {}
    }

    return () => this.#removeSubscription(subscription, keys);
  }

  off(event, handler) {
    const normalized = this.#normalizeEvent(event);

    for (const [bucketKey, set] of Array.from(this.#buckets.entries())) {
      for (const subscription of Array.from(set)) {
        const matchesEvent = subscription.registeredEvent === normalized || resolveCanonicalEvents(normalized, subscription.dialect).includes(bucketKey);
        if (matchesEvent && (!handler || subscription.handler === handler)) {
          this.#removeSubscription(subscription, [bucketKey]);
        }
      }
    }
  }

  emit(canonicalEvent, payload = null) {
    const canonicalId = this.#normalizeEvent(canonicalEvent);
    if (!canonicalId) return;

    const eventId = typeof payload === 'object' && payload !== null ? payload.eventId : undefined;
    if (this.#recordAndCheckDuplicate(eventId)) {
      return;
    }

    const invokedDirect = new Set();
    const directListeners = this.#buckets.get(canonicalId);
    if (directListeners) {
      for (const subscription of Array.from(directListeners)) {
        if (invokedDirect.has(subscription.handler)) continue;
        invokedDirect.add(subscription.handler);
        try {
          const dialectEvent = toDialectEvent(canonicalId, subscription.dialect);
          const emittedPayload = typeof payload === 'object' && payload !== null ? { ...payload, event: subscription.registeredEvent || dialectEvent } : payload;
          subscription.handler(emittedPayload);
        } catch (error) {
          this.#logger?.warn?.(`Error in '${canonicalId}' event handler:`, error);
        }
      }
    }

    const invokedWildcard = new Set();
    const wildcardListeners = this.#buckets.get('*');
    if (wildcardListeners) {
      for (const subscription of Array.from(wildcardListeners)) {
        if (invokedWildcard.has(subscription.handler)) continue;
        invokedWildcard.add(subscription.handler);
        try {
          const dialectEvent = toDialectEvent(canonicalId, subscription.dialect);
          const starPayload = typeof payload === 'object' && payload !== null ? { ...payload, event: dialectEvent } : { event: dialectEvent, value: payload };
          subscription.handler(starPayload);
        } catch (error) {
          this.#logger?.warn?.(`Error in '*' wildcard event handler:`, error);
        }
      }
    }
  }

  getDialect() {
    return this.#defaultDialect;
  }

  setDialect(dialect) {
    this.#defaultDialect = normalizeDialect(dialect);
    return this.#defaultDialect;
  }

  destroy() {
    for (const set of Array.from(this.#buckets.values())) {
      for (const subscription of Array.from(set)) {
        if (subscription.signal && subscription.onAbort) {
          try {
            subscription.signal.removeEventListener('abort', subscription.onAbort);
          } catch {}
          subscription.onAbort = null;
        }
      }
    }
    this.#buckets.clear();
    this.#seenEventIds.length = 0;
    this.#seenEventIdSet.clear();
  }
}
