import { createLogger, LOG_LEVELS } from './logger.js';
import { TIMEUPDATE_LOG_THROTTLE_MS } from './events/constants.js';
import { createCanonicalEventBus } from './events/event-bus.js';
import { normalizeIngressEvent } from './events/normalizer.js';

/**
 * Generates a unique instance identifier.
 * @param {string} [prefix='sv']
 * @returns {string}
 */
export function generateInstanceId(prefix = 'sv') {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36)}`;
}

/**
 * Creates an InstanceManager to manage media instances, adapters, exclusivity, and events.
 *
 * @param {Object} [options={}]
 * @param {string} [options.ns='sremote:'] - Namespace prefix for signal event types
 * @param {Object} [options.logger] - Custom logger methods: { log, debug, warn, error }
 * @param {Function} [options.onSignal] - Callback when media count signals are emitted: (payload) => void
 * @param {Function} [options.getIframeCount] - Function returning current live iframe count
 * @returns {Object} InstanceManager
 */
export function createInstanceManager(options = {}) {
  const { ns = 'sremote:', logger = {}, onSignal = null, getIframeCount = null } = options;

  const log = typeof logger.log === 'function' ? logger.log : () => {};
  const debug = typeof logger.debug === 'function' ? logger.debug : () => {};
  const warn = typeof logger.warn === 'function' ? logger.warn : typeof console !== 'undefined' ? console.warn.bind(console) : () => {};

  const eventLogger = createLogger({
    prefix: 'event',
    getLevel: typeof logger.level === 'number' ? () => logger.level : typeof logger.getLevel === 'function' ? logger.getLevel : undefined,
    defaultLevel: typeof logger.level === 'number' ? logger.level : LOG_LEVELS.ERROR,
  });

  const instances = new Map(); // instanceId -> { port, location, origin, note, state, mediaType, lastSeen, status, iframeEl, authenticated }
  const assignedIframeIdMap = new Map(); // instanceId -> HTMLIFrameElement
  const iframeToAssignedIdMap = new WeakMap(); // HTMLIFrameElement -> instanceId

  let exclusiveMode = null; // null | 'auto' | instanceId
  let multiModeConfig = null; // null (auto-detect) | true (force multi) | false (force single)
  let currentActiveInstanceId = null;
  let isSessionLocked = false;
  let sessionPasskey = null;
  let isSessionDenied = false;
  const sessionDeniedOrigins = new Set();
  let lastAcceptedData = null;
  let lastStateData = null;

  const eventBus =
    options.eventBus ||
    createCanonicalEventBus({
      stripPrefix: ns ? String(ns).toLowerCase() : 'sremote:',
      logger: { warn },
      onSubscribe: ({ event, handler }) => {
        // Sticky replay for accept / wildcard (canonical payload only, no handler closure stored)
        if ((event === 'accept' || event === '*') && lastAcceptedData && instances.has(lastAcceptedData.instanceId)) {
          try {
            const replayPayload = event === '*' ? { ...lastAcceptedData, event: 'accept' } : lastAcceptedData;
            setTimeout(() => {
              try {
                handler(replayPayload);
              } catch {}
            }, 0);
          } catch {}
        }

        // Sticky replay for state
        if (event === 'state' && lastStateData && instances.has(lastStateData.instanceId)) {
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

  function isMultiModeActive() {
    if (typeof multiModeConfig === 'boolean') return multiModeConfig;
    try {
      const iframesCount = typeof getIframeCount === 'function' ? getIframeCount() : typeof document !== 'undefined' ? document.querySelectorAll('iframe').length : 0;

      if (iframesCount <= 1 && instances.size <= 1) return false;
    } catch {}
    return instances.size > 1;
  }

  function getLatestActiveInstanceId() {
    const isSingle = !isMultiModeActive();

    if (isSingle && instances.size > 0) {
      currentActiveInstanceId = Array.from(instances.keys())[instances.size - 1];
      return currentActiveInstanceId;
    }

    if (currentActiveInstanceId && instances.has(currentActiveInstanceId)) {
      return currentActiveInstanceId;
    }
    let latestId = null;
    let latestTime = -1;
    for (const [id, item] of instances.entries()) {
      const seen = item.lastSeen || 0;
      if (seen > latestTime) {
        latestTime = seen;
        latestId = id;
      }
    }
    currentActiveInstanceId = latestId || Array.from(instances.keys())[instances.size - 1] || null;
    return currentActiveInstanceId;
  }

  function broadcastToPorts(payload, excludeInstanceId = null) {
    for (const [id, item] of instances.entries()) {
      if (id === excludeInstanceId) continue;
      try {
        item.port?.postMessage(payload);
      } catch {}
    }
  }

  function notifyMediaCountChange() {
    const activeInstances = Array.from(instances.entries()).map(([id, item]) => ({ instanceId: id, location: item.location, note: item.note, mediaType: item.mediaType }));
    const count = activeInstances.length;

    let payload = null;
    if (count > 1) {
      payload = { type: `${ns}multipleMediaDetected`, source: 'parent', count, instances: activeInstances };
      debug(`%c[SRemote:signal] Emit -> multipleMediaDetected (source: parent)`, 'color: #06b6d4;', payload);
    } else if (count === 1) {
      payload = { type: `${ns}singleMediaDetected`, source: 'parent', count: 1, instance: activeInstances[0] };
      debug(`%c[SRemote:signal] Emit -> singleMediaDetected (source: parent)`, 'color: #06b6d4;', payload);
    }

    if (payload) {
      if (typeof onSignal === 'function') {
        try {
          onSignal(payload);
        } catch (e) {
          warn('[sremote] Error in onSignal callback:', e);
        }
      } else if (typeof window !== 'undefined' && typeof window.postMessage === 'function') {
        window.postMessage(payload, '*');
      }
    }
  }

  let lastTimeupdateLogTime = 0;

  function emitGlobalEvent(event, payload = {}) {
    const rawEv = String(event || '').toLowerCase();
    const stripNs = ns ? String(ns).toLowerCase() : 'sremote:';
    const stripped = rawEv.startsWith(stripNs) ? rawEv.slice(stripNs.length) : rawEv;
    const { canonicalEvent: ev, payload: normalizedPayload } = normalizeIngressEvent(stripped, payload, {
      sourceDialect: payload?.sourceDialect || 'html5',
    });

    const now = Date.now();
    const shouldLogEvent = ev !== 'timeupdate' || now - lastTimeupdateLogTime >= TIMEUPDATE_LOG_THROTTLE_MS;
    if (ev === 'timeupdate' && shouldLogEvent) {
      lastTimeupdateLogTime = now;
    }

    if (shouldLogEvent) {
      if (normalizedPayload?.mediaType === 'adapter' || normalizedPayload?.source === 'adapter' || normalizedPayload?.source === 'adapter-dom-fallback') {
        const srcTag = normalizedPayload.source || 'adapter';
        const instTag = normalizedPayload.instanceId ? ` [${normalizedPayload.instanceId}]` : '';
        eventLogger.debug(`Adapter emit${instTag} (${srcTag}) -> ${ev}`, normalizedPayload);
      } else {
        eventLogger.debug(`Dispatched -> ${ev}`, normalizedPayload);
      }
    }

    if ((ev === 'accept' || rawEv === 'accept') && normalizedPayload?.instanceId) {
      lastAcceptedData = normalizedPayload;
    } else if ((ev === 'disconnect' || rawEv === 'disconnect') && normalizedPayload?.instanceId && lastAcceptedData?.instanceId === normalizedPayload.instanceId) {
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

  function pauseOthersExcept(activeInstanceId) {
    for (const [id, item] of instances.entries()) {
      if (id !== activeInstanceId) {
        try {
          if (item.isTopMedia && item.mediaElement) {
            item.mediaElement.pause?.();
          } else {
            item.port?.postMessage({ type: `${ns}pause` });
          }
        } catch {}
      }
    }
  }

  function removeInstance(instanceId, reason = 'disconnected') {
    const item = instances.get(instanceId);
    if (!item) return;
    log(`%c[SRemote:lifecycle] Instance removed: ${instanceId} (reason: ${reason})`, 'color: #ef4444; font-weight: bold;');
    try {
      item.port?.close();
    } catch {}
    instances.delete(instanceId);
    if (currentActiveInstanceId === instanceId) {
      currentActiveInstanceId = null;
    }
    notifyMediaCountChange();
    emitGlobalEvent('disconnect', { instanceId, reason, event: 'disconnect' });
  }

  return {
    instances,
    assignedIframeIdMap,
    iframeToAssignedIdMap,
    get globalEventListeners() {
      return eventBus.buckets;
    },
    eventBus,
    get exclusiveMode() {
      return exclusiveMode;
    },
    setExclusiveMode: mode => {
      exclusiveMode = mode;
    },
    get multiModeConfig() {
      return multiModeConfig;
    },
    setMultiModeConfig: mode => {
      multiModeConfig = mode;
    },
    get currentActiveInstanceId() {
      return currentActiveInstanceId;
    },
    setCurrentActiveInstanceId: id => {
      currentActiveInstanceId = id;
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
    get isSessionDenied() {
      return isSessionDenied;
    },
    setSessionDenied: denied => {
      isSessionDenied = denied;
    },
    get sessionDeniedOrigins() {
      return sessionDeniedOrigins;
    },
    isOriginDenied: origin => isSessionDenied || (Boolean(origin) && sessionDeniedOrigins.has(origin)),
    denyOrigin: origin => {
      if (origin) sessionDeniedOrigins.add(origin);
    },
    clearDeniedOrigins: () => {
      sessionDeniedOrigins.clear();
      isSessionDenied = false;
    },
    get lastAcceptedData() {
      return lastAcceptedData;
    },
    get lastStateData() {
      return lastStateData;
    },
    isMultiModeActive,
    getLatestActiveInstanceId,
    broadcastToPorts,
    notifyMediaCountChange,
    emitGlobalEvent,
    on,
    off,
    pauseOthersExcept,
    removeInstance,
  };
}

export const instance = { createManager: createInstanceManager, generateId: generateInstanceId };
