import { dom, evaluateCapabilities, readSnapshot } from '@sremote/shared/internal';
import { actions, ERROR_CODE, fail, ok } from '@sremote/shared/public';
import { logger, pageWindow } from '../core/config.js';
import { mockMediaSessionInstance } from './media-session.js';

/**
 * Gets media state snapshot from the resolver (or an explicit media element).
 */
export function getVideoState(resolver, overrideMedia = null) {
  const media = overrideMedia || resolver?.getActiveMedia?.() || null;
  return media ? readSnapshot(media) : null;
}

/**
 * Evaluates iframe capabilities for the active media instance.
 */
export function getIframeCapabilities(resolver, overrideMedia = null) {
  const media = overrideMedia || resolver?.getActiveMedia?.() || null;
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

function canMediaSessionHandle(canonical) {
  const handlers = mockMediaSessionInstance._handlers;
  const msKey =
    canonical === 'next' ? 'nexttrack' : canonical === 'previous' ? 'previoustrack' : canonical === 'seekTo' ? 'seekto' : canonical === 'seek' ? 'seekforward' : canonical;
  return handlers.has(msKey) || (canonical === 'seek' && handlers.has('seekbackward')) || (canonical === 'toggle' && (handlers.has('play') || handlers.has('pause')));
}

function resolveActiveMedia(resolver) {
  if (!resolver) return { media: null, mediaType: null };
  resolver.resolveActiveMedia?.();
  return { media: resolver.getActiveMedia?.() || null, mediaType: resolver.getMediaType?.() || null };
}

function syncMockPlaybackState(media, mediaType) {
  const realState = pageWindow?.navigator?.mediaSession?.playbackState;
  if (realState === 'playing' || realState === 'paused') {
    mockMediaSessionInstance.playbackState = realState;
    return;
  }
  if (media && mediaType !== 'adapter' && typeof media.paused === 'boolean') {
    mockMediaSessionInstance.playbackState = media.paused ? 'paused' : 'playing';
  }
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

  return async function executeControl(command, preResolvedCanonical = null) {
    const action = command?.action;
    const canonical = preResolvedCanonical || actions.resolve(action) || String(action || '').toLowerCase();

    if (canonical === 'bindMetadata') {
      handleBindMetadata({ metadata: command?.value, sendMediaSessionState });
      return ok(true, { action: 'bindMetadata', id: command?.id ?? null });
    }

    const { media, mediaType } = resolveActiveMedia(resolver);

    if (mediaType === 'adapter' && media) {
      logger
        .scope('action')
        .log(`(Userscript) Executing '${canonical}' via Adapter [${media.name || instanceId}]`, { action: canonical, value: command.value, instanceId, id: command.id });
      return actions.run(media, { ...command, action: canonical, target: instanceId, source: 'userscript' }, logger);
    }

    const hasMockHandler = mockMediaSessionInstance._handlers.size > 0;
    if ((mediaType === 'mediasession' || hasMockHandler) && canMediaSessionHandle(canonical)) {
      syncMockPlaybackState(media, mediaType);
      logger.scope('action').log(`(Userscript) Executing '${canonical}' via MediaSession [${instanceId}]`, { action: canonical, value: command.value, instanceId });
      const result = await actions.runMediaSession(mockMediaSessionInstance, canonical, command.value);
      if (result.ok) sendMediaSessionState?.(canonical);
      return result;
    }

    if ((mediaType === 'video' || mediaType === 'audio') && media) {
      if (['play', 'toggle', 'seek', 'seekTo', 'seekToLive', 'stop'].includes(canonical) && !dom.hasSource(media)) {
        return fail(ERROR_CODE.NO_MEDIA_SOURCE, `Media element has no source for action '${canonical}'`, { action: canonical, id: command?.id ?? null });
      }
      const tag = media.tagName ? media.tagName.toLowerCase() : 'media';
      logger.scope('action').log(`(Userscript) Executing '${canonical}' via DOM <${tag}> [${instanceId}]`, { action: canonical, value: command.value, instanceId, id: command.id });
      const result = await actions.run(media, { ...command, action: canonical, target: instanceId, source: 'userscript' }, logger);
      if (result.ok && ctx) {
        if (canonical === 'volume') {
          ctx.configuredVolume = command.value;
          ctx.configuredMuted = false;
        } else if (canonical === 'mute') {
          ctx.configuredMuted = typeof command.value === 'boolean' ? command.value : Boolean(media.muted);
        }
      }
      return result;
    }

    if (mediaType === 'mediasession' || hasMockHandler) {
      return fail(ERROR_CODE.UNSUPPORTED_ACTION, `MediaSession does not support action '${canonical}'`, { action: canonical, id: command?.id ?? null });
    }

    return fail(ERROR_CODE.NO_MEDIA_FOUND, `No media element or MediaSession handler found for action '${canonical}'`, { action: canonical, id: command?.id ?? null });
  };
}
