import { TIMEUPDATE_LOG_THROTTLE_MS } from './events/constants.js';
import { createCanonicalEventBus } from './events/event-bus.js';
import { toEvent } from './events/event-factory.js';
import { captureMediaSnapshot } from './events/snapshot.js';
import { evaluateCapabilities } from './events/validator.js';
import { createLogger, LOG_LEVELS } from './logger.js';
import { createTagManager } from './tag-manager.js';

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

  const instances = new Map(); // instanceId -> { port, location, origin, note, state, mediaType, lastSeen, status, iframeEl, mediaElement, authenticated }
  const assignedIframeIdMap = new Map(); // instanceId -> HTMLIFrameElement
  const iframeToAssignedIdMap = new WeakMap(); // HTMLIFrameElement -> instanceId
  const tagManager = options.tagManager || createTagManager({ instances, iframeToAssignedIdMap });

  let currentActiveInstanceId = null;
  let isSessionLocked = false;
  let sessionPasskey = null;
  let lastAcceptedData = null;
  let lastStateData = null;

  const eventBus =
    options.eventBus ||
    createCanonicalEventBus({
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

  function getLatestActiveInstanceId() {
    if (instances.size === 1) {
      currentActiveInstanceId = Array.from(instances.keys())[0];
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

  function register(instanceId, entry = {}) {
    if (!instanceId) return null;
    const existing = instances.get(instanceId) || {};
    const element = entry.element ?? entry.mediaElement ?? entry.iframeEl ?? existing.element ?? null;
    const isAdapter = entry.source === 'adapter' || Boolean(entry.isAdapter ?? existing.isAdapter);
    const isTopMedia = entry.source === 'dom' || Boolean(entry.isTopMedia ?? existing.isTopMedia);
    const source = entry.source || (isAdapter ? 'adapter' : isTopMedia ? 'dom' : 'iframe');
    const mediaType = entry.mediaType || existing.mediaType || (isAdapter ? 'adapter' : 'video');
    const merged = {
      ...existing,
      ...entry,
      instanceId,
      source,
      mediaType,
      status: entry.status || existing.status || 'ready',
      element,
      note: entry.note !== undefined ? String(entry.note) : existing.note || '',
      isAdapter,
      isTopMedia,
      lastSeen: entry.lastSeen ?? Date.now(),
    };
    instances.set(instanceId, merged);
    if (element) {
      tagManager.syncElement(instanceId, element);
    }
    return merged;
  }

  function update(instanceId, patch = {}) {
    if (!instanceId || !instances.has(instanceId)) return null;
    return register(instanceId, patch);
  }

  function get(instanceId) {
    return instanceId ? instances.get(instanceId) || null : null;
  }

  function has(instanceId) {
    return Boolean(instanceId && instances.has(instanceId));
  }

  function touch(instanceId, timestamp = Date.now()) {
    const item = instances.get(instanceId);
    if (!item) return;
    item.lastSeen = timestamp;
  }

  function setNote(instanceId, note) {
    const item = instances.get(instanceId);
    if (!item) return false;
    item.note = String(note);
    return true;
  }

  function toInfo(id, info = instances.get(id)) {
    if (!id || !info) return null;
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
      instanceId: id,
      source,
      mediaType: info.mediaType,
      status,
      mediaState,
      capabilities,
      tags: tagManager?.getTags(id) || [],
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
    for (const [id, info] of instances.entries()) {
      const entrySource = info.source || (info.isAdapter ? 'adapter' : info.isTopMedia ? 'dom' : 'iframe');
      if (sourceFilter && entrySource !== sourceFilter) continue;
      out.push(toInfo(id, info));
    }
    return out;
  }

  function resolve(target) {
    if (!target) {
      return instances.size === 1 ? Array.from(instances.keys())[0] : null;
    }
    const matched = tagManager?.resolve(target) || [];
    return matched[0] || (typeof target === 'string' && instances.has(target) ? target : null);
  }

  function cleanupMaps(instanceId) {
    assignedIframeIdMap.delete(instanceId);
    tagManager.cleanupInstance(instanceId);
    if (currentActiveInstanceId === instanceId) {
      currentActiveInstanceId = null;
    }
  }

  function registerInstance(instanceId, adapterOrInfo, meta = {}) {
    if (!instanceId) return;
    const isAdapter = Boolean(meta.isAdapter);
    const element = adapterOrInfo?.mediaElement || adapterOrInfo?.element || meta.element || null;
    return register(instanceId, {
      ...meta,
      source: isAdapter ? 'adapter' : meta.source || (meta.isTopMedia ? 'dom' : 'iframe'),
      isAdapter,
      adapter: isAdapter ? adapterOrInfo : undefined,
      element,
      ...(isAdapter && adapterOrInfo?.name ? { name: adapterOrInfo.name } : {}),
    });
  }

  function unregisterInstance(instanceId) {
    if (!instanceId) return false;
    const existed = instances.delete(instanceId);
    cleanupMaps(instanceId);
    return existed;
  }

  function removeInstance(instanceId, reason = 'disconnected') {
    const item = instances.get(instanceId);
    if (!item) return;
    log(`%c[SRemote:lifecycle] Instance removed: ${instanceId} (reason: ${reason})`, 'color: #ef4444; font-weight: bold;');
    try {
      item.port?.close();
    } catch {}
    instances.delete(instanceId);
    cleanupMaps(instanceId);
    emitGlobalEvent('disconnect', { instanceId, reason, event: 'disconnect' });
  }

  return {
    instances,
    assignedIframeIdMap,
    iframeToAssignedIdMap,
    eventBus,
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
    tagManager,
    getLatestActiveInstanceId,
    emitGlobalEvent,
    on,
    off,
    register,
    update,
    get,
    has,
    touch,
    setNote,
    toInfo,
    list,
    resolve,
    registerInstance,
    unregisterInstance,
    removeInstance,
  };
}

export const instance = { createManager: createInstanceManager, generateId: generateInstanceId };
