import { actions, captureMediaSnapshot, ERROR_CODE, evaluateCapabilities, fail, ok } from '@sremote/shared';
import { logger } from '../config.js';
import { mockMediaSessionInstance } from './media-session.js';

/**
 * Resolves media target safely from parameters or resolver.
 */
function resolveTarget(target, active, resolveFn) {
  if (target) return target;
  if (typeof active === 'function') return active();
  if (active) return active;
  if (typeof resolveFn === 'function') {
    const res = resolveFn();
    if (res && typeof res !== 'boolean') return res;
  }
  return null;
}

/**
 * Gets media state snapshot. Delegates to @sremote/shared state.get.
 */
export function getVideoState(targetMedia, activeMedia, resolveActiveMedia) {
  const media = resolveTarget(targetMedia, activeMedia, resolveActiveMedia);
  return media ? captureMediaSnapshot(media) : null;
}

/**
 * Evaluates iframe capabilities for media instance.
 */
export function getIframeCapabilities(targetMedia, activeMedia, resolveActiveMedia) {
  const media = resolveTarget(targetMedia, activeMedia, resolveActiveMedia);
  const caps = evaluateCapabilities(media);
  const msHandlers = mockMediaSessionInstance._handlers;
  const hasMs = action => msHandlers.has(action);

  return {
    ...caps,
    play: caps.play || hasMs('play'),
    pause: caps.pause || hasMs('pause'),
    toggle: caps.toggle || hasMs('play') || hasMs('pause'),
    stop: caps.stop || hasMs('stop'),
    seek: caps.seek || hasMs('seekto') || hasMs('seekforward') || hasMs('seekbackward'),
    shuffle: caps.shuffle || hasMs('shuffle'),
    next: caps.next || hasMs('nexttrack'),
    previous: caps.previous || hasMs('previoustrack'),
    hasMediaSession: Boolean((typeof navigator !== 'undefined' && navigator.mediaSession) || msHandlers.size > 0),
  };
}

/**
 * Binds metadata to MediaSession and internal mocks.
 */
function handleBindMetadata({ metadata, sendMediaSessionState } = {}) {
  if (!metadata || typeof metadata !== 'object') return;
  const artwork = Array.isArray(metadata.artwork) ? metadata.artwork.filter(a => a?.src) : [];
  const metaObj = { title: metadata.title || '', artist: metadata.artist || '', album: metadata.album || '', artwork };

  try {
    if (typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata(metaObj);
    }
    mockMediaSessionInstance.metadata = metaObj;
    logger.scope('mediaSession').log('(MediaSession) Bind metadata:', metaObj);
  } catch (e) {
    logger.warn('[sremote] Error setting MediaMetadata:', e);
  }
  sendMediaSessionState?.();
}

/**
 * Universal media controller for Iframe Agent.
 * Dispatches commands across Custom Adapters, Web MediaSession, and Native HTMLMediaElements.
 */
export function createMediaController(options = {}) {
  const ctx = options.ctx || options;
  const resolver = ctx.resolver || options.resolver;
  const instanceId = ctx.instanceId || options.instanceId;
  const notifyState = ctx.notifyState || options.notifyState;
  const sendMediaSessionState = ctx.sendMediaSessionState || options.sendMediaSessionState;

  // --- Strategy 1: Custom Ready2Use Adapter ---
  async function execAdapter(media, action, canonical, value, isPureGet, cmdId = null) {
    if (!isPureGet) {
      logger.scope('action').log(`(Userscript) Executing '${canonical}' via Adapter [${media.name || instanceId}]`, { action: canonical, value, instanceId, cmdId });
    }
    const res = await actions.run(media, canonical, value, { isPureGet, cmdId, isProgrammatic: true, instanceId, logger });
    if (!res.ok) return res;
    if (isPureGet && typeof media.getState === 'function') {
      try {
        notifyState?.(canonical, await media.getState());
      } catch {}
    }
    return res;
  }

  // --- Strategy 2: Web MediaSession API ---
  async function execMediaSession(action, canonical, value, isPureGet) {
    const check = actions.validate(canonical, value);
    if (!check.ok) {
      return fail(check.code, check.message, { action: canonical });
    }
    if (!isPureGet) {
      logger.scope('action').log(`(Userscript) Executing '${canonical}' via MediaSession [${instanceId}]`, { action: canonical, value, instanceId });
      if (canonical === 'toggle') {
        const isPaused = navigator.mediaSession?.playbackState === 'paused' || mockMediaSessionInstance.playbackState === 'paused';
        await mockMediaSessionInstance.invoke(isPaused ? 'play' : 'pause');
      } else if (canonical === 'seek') {
        await mockMediaSessionInstance.invoke(value < 0 ? 'seekbackward' : 'seekforward', { seekOffset: Math.abs(value) });
      } else {
        const msAction = canonical === 'next' ? 'nexttrack' : canonical === 'previous' ? 'previoustrack' : canonical === 'seekTo' ? 'seekto' : canonical;
        await mockMediaSessionInstance.invoke(msAction, canonical === 'seekTo' ? { seekTime: value } : {});
      }
    }
    sendMediaSessionState?.(canonical);
    return ok(true, { action: canonical });
  }

  // --- Strategy 3: HTML5 Native DOM Element (<video>/<audio>) ---
  async function execDomMedia(media, action, canonical, value, isPureGet, cmdId = null) {
    if (!isPureGet) {
      const tag = media.tagName ? media.tagName.toLowerCase() : 'media';
      logger.scope('action').log(`(Userscript) Executing '${canonical}' via DOM <${tag}> [${instanceId}]`, { action: canonical, value, instanceId, cmdId });
    }

    if (String(action || '').toLowerCase() === 'bindmetadata') {
      handleBindMetadata({ metadata: value, sendMediaSessionState });
      return ok(true, { action: 'bindMetadata' });
    }

    const res = await actions.run(media, canonical, value, { isPureGet, cmdId, isProgrammatic: true, instanceId, logger });
    if (res.ok && !isPureGet && ctx) {
      if (canonical === 'volume') {
        ctx.configuredVolume = value;
        ctx.configuredMuted = false;
      } else if (canonical === 'mute') {
        ctx.configuredMuted = typeof value === 'boolean' ? value : Boolean(media.muted);
      }
    }
    if (res.ok && isPureGet) {
      notifyState?.(canonical, captureMediaSnapshot(media));
    }
    return res;
  }

  return async function executeControl(action, value, isPureGet = false, controlOptions = {}) {
    const cmdId = controlOptions?.cmdId || null;
    const rawNorm = String(action || '').toLowerCase();
    const canonical = actions.resolve(action) || rawNorm;

    if (rawNorm === 'bindmetadata') {
      handleBindMetadata({ metadata: value, sendMediaSessionState });
      return ok(true, { action: 'bindMetadata' });
    }

    resolver?.resolveActiveMedia?.();
    let media = resolver?.getActiveMedia?.();
    let mediaType = resolver?.getMediaType?.();

    // Retry briefly if media is switching or buffering
    if (!media) {
      await new Promise(r => setTimeout(r, 120));
      resolver?.resolveActiveMedia?.();
      media = resolver?.getActiveMedia?.();
      mediaType = resolver?.getMediaType?.();
    }

    // 1. Adapter execution
    if (mediaType === 'adapter' && media && typeof media === 'object') {
      return execAdapter(media, action, canonical, value, isPureGet, cmdId);
    }

    // 2. MediaSession execution
    const hasMockHandler = mockMediaSessionInstance._handlers.size > 0;
    const msKey =
      canonical === 'next' ? 'nexttrack' : canonical === 'previous' ? 'previoustrack' : canonical === 'seekTo' ? 'seekto' : canonical === 'seek' ? 'seekforward' : canonical;
    const canHandleMs =
      mockMediaSessionInstance._handlers.has(msKey) ||
      (canonical === 'seek' && mockMediaSessionInstance._handlers.has('seekbackward')) ||
      (canonical === 'toggle' && (mockMediaSessionInstance._handlers.has('play') || mockMediaSessionInstance._handlers.has('pause')));
    if ((mediaType === 'mediasession' || hasMockHandler) && canHandleMs) {
      return execMediaSession(action, canonical, value, isPureGet);
    }

    // 3. HTML5 Video/Audio DOM execution
    if ((mediaType === 'video' || mediaType === 'audio') && media) {
      return execDomMedia(media, action, canonical, value, isPureGet, cmdId);
    }

    return fail(ERROR_CODE.NO_MEDIA_FOUND, `No media element or MediaSession handler found for action '${canonical}'`, { action: canonical });
  };
}
