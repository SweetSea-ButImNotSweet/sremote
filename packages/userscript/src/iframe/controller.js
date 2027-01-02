import { evaluateCapabilities, readSnapshot } from '@sremote/shared/internal';
import { actions, ERROR_CODE, fail, ok } from '@sremote/shared/public';
import { logger, pageWindow } from '../core/config.js';
import { mockMediaSessionInstance } from './media-session.js';
import { getMediaSessionCapabilities } from './media-session-core.js';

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
  const msCaps = getMediaSessionCapabilities(msHandlers, caps);

  return { ...msCaps, hasMediaSession: Boolean((typeof navigator !== 'undefined' && navigator.mediaSession) || msHandlers.size > 0) };
}

/**
 * Binds metadata to MediaSession and internal mocks.
 */
function handleBindMetadata({ metadata, sendMediaSessionState, commandId = null } = {}) {
  if (!metadata || typeof metadata !== 'object') {
    return fail(ERROR_CODE.INVALID_ARGUMENT, 'bindMetadata requires a metadata object', { action: 'bindMetadata', id: commandId });
  }
  const artwork = Array.isArray(metadata.artwork) ? metadata.artwork.filter(item => item?.src) : [];
  const metaObject = { title: metadata.title || '', artist: metadata.artist || '', album: metadata.album || '', artwork };

  try {
    if (typeof MediaMetadata !== 'undefined') {
      navigator.mediaSession.metadata = new MediaMetadata(metaObject);
    }
    mockMediaSessionInstance.metadata = metaObject;
    logger.scope('mediaSession').log('(MediaSession) Bind metadata:', metaObject);
  } catch (error) {
    logger.warn('[sremote] Error setting MediaMetadata:', error);
    return fail(ERROR_CODE.COMMAND_FAILED, String(error?.message || error), { action: 'bindMetadata', id: commandId });
  }
  sendMediaSessionState?.();
  return ok(true, { action: 'bindMetadata', id: commandId });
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
      return handleBindMetadata({ metadata: command?.value, sendMediaSessionState, commandId: command?.id ?? null });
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
