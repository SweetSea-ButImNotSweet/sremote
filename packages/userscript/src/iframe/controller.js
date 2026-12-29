import { actions, ERROR_CODE, fail, ok } from '@sremote/shared/public';
import { getCapabilities, readSnapshot } from '@sremote/shared/internal';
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
  return media ? readSnapshot(media) : null;
}

/**
 * Evaluates iframe capabilities for media instance.
 */
export function getIframeCapabilities(targetMedia, activeMedia, resolveActiveMedia) {
  const media = resolveTarget(targetMedia, activeMedia, resolveActiveMedia);
  const caps = getCapabilities(media);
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
  const sendMediaSessionState = ctx.sendMediaSessionState || options.sendMediaSessionState;

  // --- Strategy 1: Custom Ready2Use Adapter ---
  async function execAdapter(media, cmd, canonical) {
    logger.scope('action').log(`(Userscript) Executing '${canonical}' via Adapter [${media.name || instanceId}]`, { action: canonical, value: cmd.value, instanceId, id: cmd.id });
    return actions.run(media, { ...cmd, action: canonical, target: instanceId, source: 'userscript' }, logger);
  }

  // --- Strategy 2: Web MediaSession API ---
  async function execMediaSession(cmd, canonical) {
    logger.scope('action').log(`(Userscript) Executing '${canonical}' via MediaSession [${instanceId}]`, { action: canonical, value: cmd.value, instanceId });
    const res = await actions.runMediaSession(mockMediaSessionInstance, canonical, cmd.value);
    if (res.ok) sendMediaSessionState?.(canonical);
    return res;
  }

  // --- Strategy 3: HTML5 Native DOM Element (<video>/<audio>) ---
  async function execDomMedia(media, cmd, canonical) {
    const tag = media.tagName ? media.tagName.toLowerCase() : 'media';
    logger.scope('action').log(`(Userscript) Executing '${canonical}' via DOM <${tag}> [${instanceId}]`, { action: canonical, value: cmd.value, instanceId, id: cmd.id });

    if (String(cmd.action || '').toLowerCase() === 'bindmetadata') {
      handleBindMetadata({ metadata: cmd.value, sendMediaSessionState });
      return ok(true, { action: 'bindMetadata', id: cmd.id ?? null });
    }

    const res = await actions.run(media, { ...cmd, action: canonical, target: instanceId, source: 'userscript' }, logger);
    if (res.ok && ctx) {
      if (canonical === 'volume') {
        ctx.configuredVolume = cmd.value;
        ctx.configuredMuted = false;
      } else if (canonical === 'mute') {
        ctx.configuredMuted = typeof cmd.value === 'boolean' ? cmd.value : Boolean(media.muted);
      }
    }
    return res;
  }

  return async function executeControl(cmd) {
    const action = cmd?.action;
    const rawNorm = String(action || '').toLowerCase();
    const canonical = actions.resolve(action) || rawNorm;

    if (rawNorm === 'bindmetadata') {
      handleBindMetadata({ metadata: cmd?.value, sendMediaSessionState });
      return ok(true, { action: 'bindMetadata', id: cmd?.id ?? null });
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
      return execAdapter(media, cmd, canonical);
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
      return execMediaSession(cmd, canonical);
    }

    // 3. HTML5 Video/Audio DOM execution
    if ((mediaType === 'video' || mediaType === 'audio') && media) {
      return execDomMedia(media, cmd, canonical);
    }

    return fail(ERROR_CODE.NO_MEDIA_FOUND, `No media element or MediaSession handler found for action '${canonical}'`, { action: canonical, id: cmd?.id ?? null });
  };
}
