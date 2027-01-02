import { packet } from '@sremote/shared/public';
import { generateInstanceId, setNativeProperty, toEvent } from '@sremote/shared/internal';
import { logger } from '../core/config.js';
import { VERSION } from '../core/constants.js';
import { Storage } from '../core/storage.js';
import { checkPermission, normalizeOrigin } from '../core/utils.js';
import { hideConnectedIndicator, showConnectedIndicator } from '../ui/indicator-badge.js';
import { createMediaController, getVideoState } from './controller.js';
import { createIframeDispatcher } from './dispatcher.js';
import { createMediaEventEmitter } from './event-emitter.js';
import { disconnectShadowObservers, setupMediaHooks } from './hooks.js';
import { createMediaResolver } from './media-hunter.js';
import { hookMediaSession, mockMediaSessionInstance } from './media-session.js';
import { createRpcRegistry } from './rpc.js';
import { IframeStyleEngine } from './style-engine.js';
import { createIframeTransport } from './transport.js';

function resolveTopOrigin() {
  try {
    if (window.top?.location?.origin) return window.top.location.origin;
  } catch {}
  if (location.ancestorOrigins?.length > 0) {
    return location.ancestorOrigins[location.ancestorOrigins.length - 1];
  }
  if (document.referrer) {
    try {
      return new URL(document.referrer).origin;
    } catch {}
  }
  return null;
}

function readSelfAssignedId() {
  try {
    if (window.name && typeof window.name === 'string') {
      const nameMatch = window.name.match(/(?:sremote_id|data-sremote-id)=([^&;\s]+)/i);
      if (nameMatch) return decodeURIComponent(nameMatch[1]);
    }
    if (location.hash) {
      const hashMatch = location.hash.match(/[#&]sremote_id=([^&]+)/i);
      if (hashMatch) return decodeURIComponent(hashMatch[1]);
    }
    if (location.search) {
      const searchMatch = location.search.match(/[?&]sremote_id=([^&]+)/i);
      if (searchMatch) return decodeURIComponent(searchMatch[1]);
    }
  } catch {}
  return null;
}

export function initIframeAgent() {
  // ==========================================
  // PHASE 1: Environment, Security & State Setup
  // ==========================================
  const topOrigin = resolveTopOrigin();

  const normTop = normalizeOrigin(topOrigin);

  // Check if top window permanently blocked in Storage.permissions
  const isTopBlocked = normTop ? Storage.permissions.get(normTop, '*') === 0 || Storage.permissions.get('*', normTop) === 0 : false;
  if (isTopBlocked) {
    return;
  }

  if (topOrigin) {
    const pairPerm = checkPermission(topOrigin, location.origin);
    if (pairPerm.isDenied) {
      return;
    }
  }

  logger.log(`%c[sremote v${VERSION}] Injected into frame:`, 'background: #0284c7; color: #fff; font-weight: bold; padding: 2px 6px;', location.href);

  const selfAssignedId = readSelfAssignedId();

  let instanceId = selfAssignedId || generateInstanceId();
  let mediaPort = null;
  let configuredVolume = null;
  let configuredMuted = null;
  const createdMediaPool = new WeakSet();
  let observer = null;
  let livenessScheduled = null;

  // ==========================================
  // PHASE 2: Base Communication & Notification Core
  // ==========================================
  function closeMediaPort() {
    if (mediaPort) {
      try {
        mediaPort.close();
      } catch {}
      mediaPort = null;
    }
  }

  function emitToParent(eventOrAction, payload = {}) {
    const lowerEvt = String(eventOrAction || '').toLowerCase();
    if (!handshake.primaryAuthorizedOrigin && lowerEvt !== 'accept') {
      return;
    }

    const ev = toEvent(eventOrAction, { source: 'iframe', instanceId, location: location.href, origin: location.origin, ...payload });
    const pkt = packet.event(ev);
    logger.debug(`%c[SRemote:signal] Iframe emit -> ${ev.event} (source: iframe)`, 'color: #10b981;', pkt);

    if (mediaPort) {
      try {
        mediaPort.postMessage(pkt);
      } catch {}
    }
  }

  function sendMediaSessionState(action, specificValue) {
    const ms = navigator.mediaSession || mockMediaSessionInstance;
    const payload = {
      playbackState: ms?.playbackState,
      metadata: ms?.metadata ? { title: ms.metadata.title, artist: ms.metadata.artist, album: ms.metadata.album, artwork: ms.metadata.artwork || [] } : null,
      supportedActions: Array.from(mockMediaSessionInstance._handlers.keys()),
    };
    if (specificValue !== undefined) payload.value = specificValue;
    emitToParent(action || 'mediaSessionState', payload);
  }

  function notifyState(action, specificValue) {
    const mediaType = resolver.getMediaType();
    switch (mediaType) {
      case 'adapter':
      case 'video':
      case 'audio':
        emitToParent(action || 'state', { ...(specificValue !== undefined ? { value: specificValue } : {}), state: getVideoState(resolver) });
        break;
      default:
        sendMediaSessionState(action, specificValue);
    }
  }

  // ==========================================
  // PHASE 3: Resolver, Controller & RPC Registry (via IframeContext)
  // ==========================================
  const ctx = {
    get instanceId() {
      return instanceId;
    },
    set instanceId(id) {
      instanceId = id;
    },
    get configuredVolume() {
      return configuredVolume;
    },
    set configuredVolume(v) {
      configuredVolume = v;
    },
    get configuredMuted() {
      return configuredMuted;
    },
    set configuredMuted(m) {
      configuredMuted = m;
    },
    closeMediaPort,
    emitToParent,
    notifyState,
    sendMediaSessionState,
    resolver: null,
    bindPort: null,
  };

  const { bindVideoEvents, destroy: destroyEventEmitter } = createMediaEventEmitter({ ctx });
  const resolver = createMediaResolver(createdMediaPool, bindVideoEvents);
  ctx.resolver = resolver;

  const executeControl = createMediaController({ ctx });
  const rpcRegistry = createRpcRegistry({ ctx });

  // ==========================================
  // PHASE 4: Transport & Dispatcher Wiring
  // ==========================================
  function bindPort(port) {
    mediaPort = port;
    port.onmessage = e => dispatcher.dispatchPortMessage(e, port);
  }
  ctx.bindPort = bindPort;

  const handshake = createIframeTransport({ ctx });
  const dispatcher = createIframeDispatcher({ ctx, rpcRegistry, executeControl, handshake });

  // ==========================================
  // PHASE 5: Media Detection, Observer & Lifecycle
  // ==========================================
  function onMediaAvailable() {
    const activeMedia = resolver.getActiveMedia();
    const mediaType = resolver.getMediaType();
    if ((mediaType === 'video' || mediaType === 'audio') && activeMedia) {
      bindVideoEvents(activeMedia);
    }
    notifyState();
    if (handshake.primaryAuthorizedOrigin) {
      showConnectedIndicator(handshake.primaryAuthorizedOrigin, handshake.primaryAuthorizedOrigin);
    }
  }

  function trackMediaElement(el) {
    if (!el) return;
    createdMediaPool.add(el);
    if (configuredVolume !== null) setNativeProperty(el, 'volume', configuredVolume);
    if (configuredMuted !== null) setNativeProperty(el, 'muted', configuredMuted);
    bindVideoEvents(el);
    if (!resolver.getActiveMedia()) {
      resolver.resolveActiveMedia();
      if (resolver.getActiveMedia()) onMediaAvailable();
    }
  }

  // Hook constructors & MediaSession early
  hookMediaSession(() => {
    if (!mediaPort) return;
    if (!resolver.getActiveMedia()) resolver.resolveActiveMedia();
    if (resolver.getMediaType() === 'mediasession') {
      sendMediaSessionState();
    }
  });
  const teardownMediaHooks = setupMediaHooks({
    trackMediaElement,
    onElementAdded: () => {
      checkActiveMediaLiveness();
    },
  });

  function scheduleActiveMediaLiveness() {
    if (livenessScheduled) return;
    const scheduleFn = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : fn => setTimeout(fn, 16);
    livenessScheduled = scheduleFn(() => {
      livenessScheduled = null;
      checkActiveMediaLiveness();
    });
  }

  function checkActiveMediaLiveness() {
    IframeStyleEngine.maintainStyles();

    const had = Boolean(resolver.getActiveMedia());
    const oldType = resolver.getMediaType();
    const activeMedia = resolver.getActiveMedia();
    const isCurrentAttached = activeMedia && (activeMedia.isConnected || createdMediaPool.has(activeMedia));
    const resolved = resolver.resolveActiveMedia();

    if (!isCurrentAttached || !resolved) {
      if (had && !resolved) {
        logger.log(`%c[SRemote:media] Active media detached / changed in iframe. Preserving MessagePort.`, 'color: #f59e0b;');
        resolver.setActiveMedia(null);
        resolver.setMediaType(null);
        emitToParent('noMedia', { instanceId, hasMedia: false, reason: 'media_detached' });
        return;
      }
    }

    if (resolved && (!had || oldType !== resolver.getMediaType())) {
      onMediaAvailable();
    }
  }

  // Listen to Window PostMessages
  const handleWindowMessage = event => dispatcher.dispatchWindowMessage(event, mediaPort);
  window.addEventListener('message', handleWindowMessage);

  function boot() {
    if (resolver.resolveActiveMedia()) onMediaAvailable();

    if (!observer) {
      try {
        observer = new MutationObserver(scheduleActiveMediaLiveness);
        const mountTarget = document.documentElement || document.body || document;
        if (mountTarget) {
          observer.observe(mountTarget, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'currentSrc'] });
        }
      } catch {}
    }

    IframeStyleEngine.maintainStyles();

    let teardownDone = false;
    const handleTeardown = event => {
      if (teardownDone) return;
      teardownDone = true;
      if (livenessScheduled) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(livenessScheduled);
        livenessScheduled = null;
      }
      const reason = event?.type || 'page_unload';
      try {
        emitToParent('disconnect', { instanceId, reason });
      } catch {}
      try {
        window.removeEventListener('message', handleWindowMessage);
        handshake.resetConnection?.(reason);
        observer?.disconnect();
        teardownMediaHooks?.();
        disconnectShadowObservers();
        destroyEventEmitter();
      } catch {}
      try {
        hideConnectedIndicator();
        closeMediaPort();
      } catch {}
    };

    try {
      window.addEventListener('pagehide', handleTeardown, { capture: true });
    } catch {}
  }

  const announceReadyToParent = () => {
    try {
      if (window.top && window.top !== window) {
        handshake.sendSyn();
      }
    } catch {}
  };

  if (document.readyState === 'loading') {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        boot();
        announceReadyToParent();
      },
      { once: true },
    );
  } else {
    boot();
    announceReadyToParent();
  }
}
