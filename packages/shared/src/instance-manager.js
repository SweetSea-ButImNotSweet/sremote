import { TIMEUPDATE_LOG_THROTTLE_MS } from './events/constants.js';
import { createCanonicalEventBus } from './events/event-bus.js';
import { toEvent } from './events/event-factory.js';
import { captureMediaSnapshot } from './events/snapshot.js';
import { evaluateCapabilities } from './events/validator.js';
import { createLogger, LOG_LEVELS } from './logger.js';
import { createTagManager } from './tag-manager.js';

/**
 * Generates an internal ephemeral channel token for non-DOM transport routing.
 * @param {string} [prefix='ch']
 * @returns {string}
 */
export function generateInstanceId(prefix = 'ch') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Creates an InstanceManager keyed by Element / Adapter / internal channel token.
 *
 * @param {Object} [options={}]
 * @param {string} [options.ns='sremote:'] - Namespace prefix for event stripping
 * @param {Object} [options.logger] - Custom logger methods: { log, debug, warn, error }
 * @returns {Object} InstanceManager
 */
export function createInstanceManager(options = {}) {
  const { ns = 'sremote:', logger = {} } = options;

  const log = typeof logger?.log === 'function' ? logger.log : () => {};
  const warn = typeof logger?.warn === 'function' ? logger.warn : typeof console !== 'undefined' ? console.warn.bind(console) : () => {};

  const eventLogger = createLogger({
    prefix: 'event',
    getLevel: typeof logger?.level === 'number' ? () => logger.level : typeof logger?.getLevel === 'function' ? logger.getLevel : undefined,
    defaultLevel: typeof logger?.level === 'number' ? logger.level : LOG_LEVELS.ERROR,
  });

  const instances = new Map(); // targetKey (Element | adapter | channelToken) -> Session
  const channelMap = new Map(); // internal channelToken -> targetKey
  const elementToKeyMap = new WeakMap(); // Element -> targetKey
  const tagManager = options.tagManager || createTagManager({ instances, elementToKeyMap });

  let currentActiveKey = null;
  let isSessionLocked = false;
  let sessionPasskey = null;
  let lastAcceptedData = null;
  let lastStateData = null;

  const eventBus =
    options.eventBus ||
    createCanonicalEventBus({
      logger: { warn },
      onSubscribe: ({ event, handler }) => {
        if ((event === 'accept' || event === '*') && lastAcceptedData && instances.has(lastAcceptedData.target)) {
          try {
            const replayPayload = event === '*' ? { ...lastAcceptedData, event: 'accept' } : lastAcceptedData;
            setTimeout(() => {
              try {
                handler(replayPayload);
              } catch {}
            }, 0);
          } catch {}
        }

        if (event === 'state' && lastStateData && instances.has(lastStateData.target)) {
          try {
            const replayPayload = { ...lastStateData, event: 'state' };
            setTimeout(() => {
              try {
                handler(replayPayload);
              } catch {}
            }, 0);
          } catch {}
        }
      },
    });

  function getLatestActiveKey() {
    if (instances.size === 1) {
      currentActiveKey = Array.from(instances.keys())[0];
      return currentActiveKey;
    }

    if (currentActiveKey && instances.has(currentActiveKey)) {
      return currentActiveKey;
    }

    let latestKey = null;
    let latestTime = -1;
    for (const [key, item] of instances.entries()) {
      const seen = item.lastSeen || 0;
      if (seen > latestTime) {
        latestTime = seen;
        latestKey = key;
      }
    }
    currentActiveKey = latestKey || Array.from(instances.keys())[instances.size - 1] || null;
    return currentActiveKey;
  }

  let lastTimeupdateLogTime = 0;

  function emitGlobalEvent(event, payload = {}) {
    const rawEv = String(event || '').toLowerCase();
    const stripNs = ns ? String(ns).toLowerCase() : 'sremote:';
    const stripped = rawEv.startsWith(stripNs) ? rawEv.slice(stripNs.length) : rawEv;
    const isReadyEvent = payload && typeof payload === 'object' && typeof payload.eventId === 'number' && 'causedBy' in payload && payload.event === stripped;
    const normalizedPayload = isReadyEvent ? payload : toEvent(stripped, payload);
    const ev = normalizedPayload.event;

    const now = Date.now();
    const shouldLogEvent = ev !== 'timeupdate' || now - lastTimeupdateLogTime >= TIMEUPDATE_LOG_THROTTLE_MS;
    if (ev === 'timeupdate' && shouldLogEvent) {
      lastTimeupdateLogTime = now;
    }

    if (shouldLogEvent) {
      if (normalizedPayload?.mediaType === 'adapter' || normalizedPayload?.source === 'adapter' || normalizedPayload?.source === 'adapter-dom-fallback') {
        const srcTag = normalizedPayload.source || 'adapter';
        eventLogger.debug(`Adapter emit (${srcTag}) -> ${ev}`, normalizedPayload);
      } else {
        eventLogger.debug(`Dispatched -> ${ev}`, normalizedPayload);
      }
    }

    if ((ev === 'accept' || rawEv === 'accept') && normalizedPayload?.target) {
      lastAcceptedData = normalizedPayload;
    } else if ((ev === 'disconnect' || rawEv === 'disconnect') && normalizedPayload?.target && lastAcceptedData?.target === normalizedPayload.target) {
      lastAcceptedData = null;
      lastStateData = null;
    }

    if (normalizedPayload?.state) {
      lastStateData = { ...normalizedPayload, event: ev };
    }

    eventBus.emit(ev, normalizedPayload);
  }

  function on(event, handler, keyOrOptions = null) {
    return eventBus.on(event, handler, keyOrOptions);
  }

  function off(event, handler) {
    return eventBus.off(event, handler);
  }

  function resolveKey(targetKey) {
    if (!targetKey) return null;
    if (instances.has(targetKey)) return targetKey;
    if (typeof targetKey === 'string' && channelMap.has(targetKey)) return channelMap.get(targetKey);
    if (typeof targetKey === 'object' && targetKey.nodeType === 1 && elementToKeyMap.has(targetKey)) {
      return elementToKeyMap.get(targetKey);
    }
    return null;
  }

  function register(targetKey, entry = {}) {
    const key = targetKey ?? entry.element ?? entry.adapter ?? entry.channelToken;
    if (!key) return null;

    const existing = instances.get(key) || {};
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

    instances.set(key, merged);
    if (channelToken) {
      channelMap.set(channelToken, key);
    }
    if (element?.nodeType === 1) {
      elementToKeyMap.set(element, key);
      tagManager.syncElement(key, element);
    }
    return merged;
  }

  function has(target) {
    return Boolean(resolveKey(target));
  }

  function setNote(target, note) {
    const key = resolve(target) || resolveKey(target);
    const item = key ? instances.get(key) : null;
    if (!item) return false;
    item.note = String(note);
    return true;
  }

  function updateState(target, state, _opts = {}) {
    const key = resolveKey(target) || resolve(target);
    const item = key ? instances.get(key) : null;
    if (!item) return false;
    item.state = state;
    item.lastSeen = Date.now();
    return true;
  }

  function toInfo(targetKey, info = instances.get(targetKey)) {
    if (!targetKey || !info) return null;
    const source = info.source || (info.isAdapter ? 'adapter' : info.isTopMedia ? 'dom' : 'iframe');
    const element = info.element ?? info.mediaElement ?? info.iframeEl ?? null;
    let mediaState = info.state || null;
    let capabilities = info.capabilities || null;

    if (source === 'adapter' && info.adapter) {
      mediaState = captureMediaSnapshot(info.adapter);
      capabilities = evaluateCapabilities(info.adapter);
    } else if (source === 'dom' && element) {
      mediaState = captureMediaSnapshot(element);
      capabilities = evaluateCapabilities(element);
    } else if (!capabilities) {
      capabilities = { ...evaluateCapabilities(null), hasNative: Boolean(info.mediaType === 'video' || info.mediaType === 'audio') };
    }

    const status = info.fsm?.transportState
      ? info.fsm.transportState === 'CONNECTED'
        ? 'ready'
        : String(info.fsm.transportState).toLowerCase()
      : info.status || 'ready';

    return {
      target: info.adapter || element || targetKey,
      element,
      source,
      mediaType: info.mediaType,
      status,
      mediaState,
      capabilities,
      tags: tagManager?.getTags(targetKey) || [],
      note: info.note || '',
      ...(info.location !== undefined ? { location: info.location } : {}),
      ...(info.origin !== undefined ? { origin: info.origin } : {}),
      ...(info.lastSeen !== undefined ? { lastSeen: info.lastSeen } : {}),
      ...(info.name ? { name: info.name } : {}),
    };
  }

  function list(filter = null) {
    const sourceFilter = filter?.source || null;
    const out = [];
    for (const [key, info] of instances.entries()) {
      const entrySource = info.source || (info.isAdapter ? 'adapter' : info.isTopMedia ? 'dom' : 'iframe');
      if (sourceFilter && entrySource !== sourceFilter) continue;
      out.push(toInfo(key, info));
    }
    return out;
  }

  function resolve(target) {
    if (!target) {
      return instances.size === 1 ? Array.from(instances.keys())[0] : null;
    }
    const direct = resolveKey(target);
    if (direct) return direct;
    const matched = tagManager?.resolve(target) || [];
    return matched[0] || null;
  }

  function cleanupMaps(key, item) {
    if (item?.channelToken) {
      channelMap.delete(item.channelToken);
    }
    if (item?.element?.nodeType === 1) {
      elementToKeyMap.delete(item.element);
    }
    tagManager.cleanupInstance(key);
    if (currentActiveKey === key) {
      currentActiveKey = null;
    }
  }

  function runEntryDispose(item) {
    if (typeof item?.dispose !== 'function') return;
    try {
      item.dispose();
    } catch {}
  }

  function unregisterInstance(target) {
    const key = resolveKey(target) || resolve(target);
    if (!key) return false;
    const item = instances.get(key);
    if (!item) return false;
    instances.delete(key);
    cleanupMaps(key, item);
    runEntryDispose(item);
    return true;
  }

  function removeInstance(target, reason = 'disconnected') {
    const key = resolveKey(target) || resolve(target);
    const item = key ? instances.get(key) : null;
    if (!item) return;
    log(`%c[SRemote:lifecycle] Instance removed (reason: ${reason})`, 'color: #ef4444; font-weight: bold;');
    try {
      item.port?.close();
    } catch {}
    instances.delete(key);
    cleanupMaps(key, item);
    runEntryDispose(item);
    emitGlobalEvent('disconnect', { target: item.target, element: item.element, reason, event: 'disconnect' });
  }

  function destroy() {
    for (const [key, item] of Array.from(instances.entries())) {
      instances.delete(key);
      cleanupMaps(key, item);
      runEntryDispose(item);
    }
    channelMap.clear();
    eventBus?.destroy?.();
  }

  return {
    instances,
    channelMap,
    elementToKeyMap,
    eventBus,
    get currentActiveInstanceId() {
      return currentActiveKey;
    },
    setCurrentActiveInstanceId: key => {
      currentActiveKey = key;
    },
    get isSessionLocked() {
      return isSessionLocked;
    },
    verifySessionPasskey: candidateKey => {
      if (!isSessionLocked) return true;
      const cleanKey = candidateKey ? String(candidateKey).trim() : null;
      if (!sessionPasskey) return Boolean(cleanKey && cleanKey.length > 0);
      return Boolean(cleanKey && cleanKey === sessionPasskey);
    },
    setSessionLocked: (locked, passkey = null) => {
      isSessionLocked = Boolean(locked);
      sessionPasskey = passkey ? String(passkey).trim() : null;
    },
    tagManager,
    getLatestActiveInstanceId: getLatestActiveKey,
    getLatestActiveKey,
    emitGlobalEvent,
    on,
    off,
    register,
    has,
    setNote,
    updateState,
    toInfo,
    list,
    resolve,
    unregisterInstance,
    removeInstance,
    destroy,
  };
}

export const instance = { createManager: createInstanceManager, generateId: generateInstanceId };
