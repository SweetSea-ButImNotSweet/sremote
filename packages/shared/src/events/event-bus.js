import { DEFAULT_EVENT_DIALECT, normalizeDialect, resolveCanonicalEvents, toDialectEvent } from './dialect.js';

const DEFAULT_PROVENANCE_CACHE_SIZE = 64;

/**
 * Creates a Canonical Event Bus with:
 * - Per-subscription dialect snapshots (eliminates runtime dialect-switching races)
 * - AbortSignal & manual off() cleanup (prevents wrapped-listener leaks)
 * - Bounded source-provenance deduplication (prevents duplicate forwarding without dropping valid repeated events)
 * - Re-entrant safe listener iteration
 *
 * @param {Object} [options={}]
 * @param {'html5' | 'sremote' | 'vivid'} [options.defaultDialect='html5']
 * @param {string | null} [options.stripPrefix=null] - Optional prefix to strip (e.g. 'sremote:')
 * @param {Object | null} [options.logger=null]
 * @param {Function | null} [options.onSubscribe=null] - Hook `(meta) => void` for sticky replay / bridge sync
 * @param {number} [options.provenanceCacheSize=64]
 */
export function createCanonicalEventBus(options = {}) {
  let defaultDialect = normalizeDialect(options.defaultDialect || DEFAULT_EVENT_DIALECT);
  const stripPrefix = options.stripPrefix ? String(options.stripPrefix).toLowerCase() : null;
  const logger = options.logger || null;
  const onSubscribe = typeof options.onSubscribe === 'function' ? options.onSubscribe : null;
  const provenanceCacheSize = Number.isFinite(options.provenanceCacheSize) ? options.provenanceCacheSize : DEFAULT_PROVENANCE_CACHE_SIZE;

  /** @type {Map<string, Set<{ handler: Function, dialect: 'html5'|'sremote'|'vivid', registeredEvent: string, key: any, signal: AbortSignal|null, onAbort: Function|null }>>} */
  const buckets = new Map();
  const seenEventIds = [];
  const seenEventIdSet = new Set();

  function recordAndCheckDuplicate(eventId) {
    if (eventId === undefined || eventId === null) return false;
    if (seenEventIdSet.has(eventId)) return true;
    seenEventIdSet.add(eventId);
    seenEventIds.push(eventId);
    if (seenEventIds.length > provenanceCacheSize) {
      const oldest = seenEventIds.shift();
      seenEventIdSet.delete(oldest);
    }
    return false;
  }

  function resolveSubscriptionKeys(event, dialect) {
    const rawEv = String(event || '')
      .toLowerCase()
      .trim();
    const isPrefixed = Boolean(stripPrefix && rawEv.startsWith(stripPrefix));
    const ev = isPrefixed ? rawEv.slice(stripPrefix.length) : rawEv;
    const canonicals = isPrefixed ? [ev] : resolveCanonicalEvents(ev, dialect);
    const keys = new Set(canonicals);
    if (isPrefixed || (stripPrefix && ev === 'ready')) {
      keys.add(ev);
    }
    return { rawEv, ev, keys };
  }

  function removeSubscription(sub, targetKeys = null) {
    if (sub.signal && sub.onAbort) {
      try {
        sub.signal.removeEventListener('abort', sub.onAbort);
      } catch {}
      sub.onAbort = null;
    }

    const keysToScan = targetKeys || buckets.keys();
    for (const k of Array.from(keysToScan)) {
      const set = buckets.get(k);
      if (set) {
        set.delete(sub);
        if (set.size === 0) {
          buckets.delete(k);
        }
      }
    }
  }

  function on(event, handler, keyOrOptions = null) {
    if (typeof handler !== 'function') return () => {};

    const opts = typeof keyOrOptions === 'object' && keyOrOptions !== null ? keyOrOptions : { key: keyOrOptions };
    const signal = opts.signal || null;
    if (signal?.aborted) {
      return () => {};
    }

    const subDialect = normalizeDialect(opts.dialect || defaultDialect);
    const { rawEv, ev, keys } = resolveSubscriptionKeys(event, subDialect);

    const sub = {
      handler,
      dialect: subDialect,
      registeredEvent: ev,
      key: opts.key ?? null,
      signal,
      onAbort: null,
    };

    if (signal && typeof signal.addEventListener === 'function') {
      sub.onAbort = () => removeSubscription(sub, keys);
      signal.addEventListener('abort', sub.onAbort, { once: true });
    }

    for (const k of keys) {
      if (!buckets.has(k)) buckets.set(k, new Set());
      buckets.get(k).add(sub);
    }

    if (onSubscribe) {
      try {
        onSubscribe({ rawEvent: rawEv, event: ev, dialect: subDialect, key: sub.key, handler, sub });
      } catch {}
    }

    return () => removeSubscription(sub, keys);
  }

  function off(event, handler) {
    const rawEv = String(event || '')
      .toLowerCase()
      .trim();
    const isPrefixed = Boolean(stripPrefix && rawEv.startsWith(stripPrefix));
    const ev = isPrefixed ? rawEv.slice(stripPrefix.length) : rawEv;

    for (const [bucketKey, set] of Array.from(buckets.entries())) {
      for (const sub of Array.from(set)) {
        const matchesEvent =
          sub.registeredEvent === ev ||
          resolveCanonicalEvents(ev, sub.dialect).includes(bucketKey) ||
          (isPrefixed && bucketKey === ev);
        if (matchesEvent && (!handler || sub.handler === handler)) {
          removeSubscription(sub, [bucketKey]);
        }
      }
    }
  }

  function emit(canonicalEvent, payload = null) {
    const canonicalId = String(canonicalEvent || '')
      .toLowerCase()
      .trim();
    if (!canonicalId) return;

    const eventId = typeof payload === 'object' && payload !== null ? payload.eventId : undefined;
    if (recordAndCheckDuplicate(eventId)) {
      return;
    }

    const invokedDirect = new Set();

    const directListeners = buckets.get(canonicalId);
    if (directListeners) {
      for (const sub of Array.from(directListeners)) {
        if (invokedDirect.has(sub.handler)) continue;
        invokedDirect.add(sub.handler);
        try {
          const dialectEv = toDialectEvent(canonicalId, sub.dialect);
          const emittedPayload =
            typeof payload === 'object' && payload !== null
              ? { ...payload, event: sub.registeredEvent || dialectEv, canonicalEvent: canonicalId }
              : payload;
          sub.handler(emittedPayload);
        } catch (err) {
          logger?.warn?.(`Error in '${canonicalId}' event handler:`, err);
        }
      }
    }

    const invokedWildcard = new Set();
    const wildcardListeners = buckets.get('*');
    if (wildcardListeners) {
      for (const sub of Array.from(wildcardListeners)) {
        if (invokedWildcard.has(sub.handler)) continue;
        invokedWildcard.add(sub.handler);
        try {
          const dialectEv = toDialectEvent(canonicalId, sub.dialect);
          const starPayload =
            typeof payload === 'object' && payload !== null
              ? { ...payload, event: dialectEv, canonicalEvent: canonicalId }
              : { event: dialectEv, canonicalEvent: canonicalId, value: payload };
          sub.handler(starPayload);
        } catch (err) {
          logger?.warn?.(`Error in '*' wildcard event handler:`, err);
        }
      }
    }
  }

  function getDialect() {
    return defaultDialect;
  }

  function setDialect(dialect) {
    defaultDialect = normalizeDialect(dialect);
    return defaultDialect;
  }

  function destroy() {
    for (const set of Array.from(buckets.values())) {
      for (const sub of Array.from(set)) {
        if (sub.signal && sub.onAbort) {
          try {
            sub.signal.removeEventListener('abort', sub.onAbort);
          } catch {}
          sub.onAbort = null;
        }
      }
    }
    buckets.clear();
    seenEventIds.length = 0;
    seenEventIdSet.clear();
  }

  return {
    on,
    off,
    emit,
    getDialect,
    setDialect,
    destroy,
    get buckets() {
      return buckets;
    },
  };
}
