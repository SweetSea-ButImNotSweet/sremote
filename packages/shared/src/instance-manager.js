import { createLogger, LOG_LEVELS } from './logger.js';
import { TIMEUPDATE_LOG_THROTTLE_MS } from './events/constants.js';
import { resolveCanonicalEvents } from './events/dialect.js';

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
  const globalEventListeners = new Map();

  let exclusiveMode = null; // null | 'auto' | instanceId
  let multiModeConfig = null; // null (auto-detect) | true (force multi) | false (force single)
  let currentActiveInstanceId = null;
  let isSessionLocked = false;
  let sessionPasskey = null;
  let isSessionDenied = false;
  const sessionDeniedOrigins = new Set();
  let lastAcceptedData = null;
  let lastStateData = null;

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
    const ev = rawEv.replace(/^sremote:/, '');
    const fullEv = `sremote:${ev}`;

    const now = Date.now();
    const shouldLogEvent = ev !== 'timeupdate' || now - lastTimeupdateLogTime >= TIMEUPDATE_LOG_THROTTLE_MS;
    if (ev === 'timeupdate' && shouldLogEvent) {
      lastTimeupdateLogTime = now;
    }

    if (shouldLogEvent) {
      if (payload?.mediaType === 'adapter' || payload?.source === 'adapter' || payload?.source === 'adapter-dom-fallback') {
        const srcTag = payload.source || 'adapter';
        const instTag = payload.instanceId ? ` [${payload.instanceId}]` : '';
        eventLogger.debug(`Adapter emit${instTag} (${srcTag}) -> ${ev}`, payload);
      } else {
        eventLogger.debug(`Dispatched -> ${ev}`, payload);
      }
    }

    if ((ev === 'accept' || rawEv === 'accept') && payload?.instanceId) {
      lastAcceptedData = payload;
    } else if ((ev === 'disconnect' || rawEv === 'disconnect') && payload?.instanceId && lastAcceptedData?.instanceId === payload.instanceId) {
      lastAcceptedData = null;
      lastStateData = null;
    }

    if (payload?.state) {
      lastStateData = { ...payload, event: ev };
    }

    const invoked = new Set();
    const triggerHandlers = targetMap => {
      if (!targetMap) return;
      for (const fn of targetMap) {
        if (invoked.has(fn)) continue;
        invoked.add(fn);
        try {
          fn(payload);
        } catch (e) {
          warn('[sremote] Error in event listener:', e);
        }
      }
    };

    triggerHandlers(globalEventListeners.get(ev));
    if (fullEv !== ev) {
      triggerHandlers(globalEventListeners.get(fullEv));
    }

    const wildcardListeners = globalEventListeners.get('*');
    if (wildcardListeners) {
      const starPayload = typeof payload === 'object' && payload !== null ? { ...payload, event: ev } : { event: ev, value: payload };
      for (const fn of wildcardListeners) {
        try {
          fn(starPayload);
        } catch (e) {
          warn('[sremote] Error in wildcard listener:', e);
        }
      }
    }
  }

  function resolveListenerKeys(event) {
    const rawEv = String(event || '').toLowerCase().trim();
    const isPrefixed = rawEv.startsWith('sremote:');
    const ev = rawEv.replace(/^sremote:/, '');
    const canonicals = isPrefixed ? [ev] : resolveCanonicalEvents(ev, 'html5');
    const keys = new Set(canonicals);
    if (isPrefixed || ev === 'ready') {
      keys.add(ev);
    }
    return { ev, keys };
  }

  function on(event, handler) {
    if (typeof handler !== 'function') return () => {};
    const { ev, keys } = resolveListenerKeys(event);

    const addListener = key => {
      if (!globalEventListeners.has(key)) globalEventListeners.set(key, new Set());
      globalEventListeners.get(key).add(handler);
    };

    for (const k of keys) {
      addListener(k);
      const fullK = `sremote:${k}`;
      if (fullK !== k) {
        addListener(fullK);
      }
    }

    // Sticky replay for accept / wildcard
    if ((ev === 'accept' || ev === '*') && lastAcceptedData && instances.has(lastAcceptedData.instanceId)) {
      try {
        const replayPayload = ev === '*' ? { ...lastAcceptedData, event: 'accept' } : lastAcceptedData;
        setTimeout(() => {
          try {
            handler(replayPayload);
          } catch {}
        }, 0);
      } catch {}
    }

    // Sticky replay for state
    if (ev === 'state' && lastStateData && instances.has(lastStateData.instanceId)) {
      try {
        const replayPayload = { ...lastStateData, event: 'state' };
        setTimeout(() => {
          try {
            handler(replayPayload);
          } catch {}
        }, 0);
      } catch {}
    }

    return () => off(event, handler);
  }

  function off(event, handler) {
    const { keys } = resolveListenerKeys(event);

    const removeListener = key => {
      const set = globalEventListeners.get(key);
      if (set) {
        if (handler) set.delete(handler);
        else globalEventListeners.delete(key);
      }
    };

    for (const k of keys) {
      removeListener(k);
      removeListener(`sremote:${k}`);
    }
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
    globalEventListeners,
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
