const sharedLastKnownDurationMap = new WeakMap();
const mediaDiagnosticsMap = new WeakMap();

/**
 * Updates transient diagnostics state (isBuffering, isStalled, autoplayBlocked) for a media element or adapter.
 *
 * @param {HTMLMediaElement|Object} media
 * @param {Partial<{ isBuffering: boolean, isStalled: boolean, autoplayBlocked: boolean }>} patch
 */
export function setMediaDiagnostics(media, patch) {
  if (!media || typeof media !== 'object' || !patch || typeof patch !== 'object') return;
  try {
    const prev = mediaDiagnosticsMap.get(media) || { isBuffering: false, isStalled: false, autoplayBlocked: false };
    mediaDiagnosticsMap.set(media, { ...prev, ...patch });
  } catch {}
}

/**
 * Retrieves transient diagnostics state for a media element or adapter.
 *
 * @param {HTMLMediaElement|Object} media
 * @returns {{ isBuffering: boolean, isStalled: boolean, autoplayBlocked: boolean }}
 */
export function getMediaDiagnostics(media) {
  const defaults = { isBuffering: false, isStalled: false, autoplayBlocked: false };
  if (!media || typeof media !== 'object') return defaults;
  try {
    return mediaDiagnosticsMap.get(media) || defaults;
  } catch {
    return defaults;
  }
}

/**
 * Converts a native HTML5 TimeRanges object or array of segments into serializable `{ start, end }[]`.
 *
 * @param {TimeRanges|Array<{start: number, end: number}>|null|undefined} ranges
 * @returns {Array<{ start: number, end: number }>}
 */
export function serializeTimeRanges(ranges) {
  if (!ranges) return [];
  if (Array.isArray(ranges)) {
    return ranges
      .map(r => ({ start: Number(r?.start ?? 0), end: Number(r?.end ?? 0) }))
      .filter(r => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end >= r.start);
  }
  const result = [];
  try {
    const len = ranges.length ?? 0;
    for (let i = 0; i < len; i++) {
      const start = ranges.start(i);
      const end = ranges.end(i);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start) {
        result.push({ start, end });
      }
    }
  } catch {}
  return result;
}

/**
 * Normalizes a snapshot object so all v4.2 inspection fields are consistently populated.
 *
 * @param {Object} raw
 * @param {HTMLMediaElement|Object} [media]
 * @returns {import('../index.d.ts').SRemoteMediaState}
 */
export function normalizeMediaSnapshot(raw = {}, media = null) {
  const diag = getMediaDiagnostics(media);
  const videoWidth = Number(raw.videoWidth ?? media?.videoWidth ?? 0) || 0;
  const videoHeight = Number(raw.videoHeight ?? media?.videoHeight ?? 0) || 0;
  const aspectRatio =
    raw.aspectRatio !== undefined
      ? raw.aspectRatio
      : videoWidth > 0 && videoHeight > 0
        ? Number((videoWidth / videoHeight).toFixed(4))
        : null;

  const bufferedRanges = serializeTimeRanges(raw.bufferedRanges ?? media?.buffered);
  const seekableRanges = serializeTimeRanges(raw.seekableRanges ?? media?.seekable);
  const bufferedEnd = raw.buffered ?? (bufferedRanges.length > 0 ? bufferedRanges[bufferedRanges.length - 1].end : 0);
  const readyState = raw.readyState ?? media?.readyState ?? 0;
  const networkState = raw.networkState ?? media?.networkState ?? 0;
  const isPaused = Boolean(raw.paused ?? true);
  const mediaLive = typeof media?.isLive === 'function' ? media.isLive() : media?.isLive;
  const isLive = Boolean(raw.isLive !== undefined ? raw.isLive : raw.duration === Infinity || mediaLive === true);
  const isEnded = isLive ? false : Boolean(raw.ended ?? false);

  const isBuffering = Boolean(raw.isBuffering ?? (diag.isBuffering || (!isPaused && !isEnded && readyState > 0 && readyState < 3)));
  const isStalled = Boolean(raw.isStalled ?? diag.isStalled);
  const autoplayBlocked = Boolean(raw.autoplayBlocked ?? diag.autoplayBlocked);

  return {
    ...raw,
    ended: isEnded,
    isLive,
    buffered: bufferedEnd,
    bufferedRanges,
    seekableRanges,
    readyState,
    networkState,
    isBuffering,
    isStalled,
    autoplayBlocked,
    videoWidth,
    videoHeight,
    aspectRatio,
  };
}

/**
 * Extracts standardized media state snapshot from a HTMLMediaElement or adapter.
 *
 * @param {HTMLMediaElement|Object} media
 * @returns {import('../index.d.ts').SRemoteMediaState|null}
 */
export function captureMediaSnapshot(media) {
  if (!media) return null;

  // If already an adapter with getState()
  if (typeof media.getState === 'function') {
    try {
      const adapterState = media.getState();
      if (adapterState && typeof adapterState === 'object' && typeof adapterState.then !== 'function') {
        return normalizeMediaSnapshot(adapterState, media);
      }
      return adapterState;
    } catch {}
  }

  const curVol = media.volume ?? 1;
  const curMuted = media.muted ?? false;
  const curTime = media.currentTime ?? 0;
  const rawDur = media.duration;
  const curRate = media.playbackRate ?? 1;
  const isPaused = typeof media.paused === 'function' ? media.paused() : Boolean(media.paused ?? true);
  const isEnded = Boolean(media.ended);
  const curReadyState = media.readyState ?? 0;
  const curNetworkState = media.networkState ?? 0;
  const curSrc = media.currentSrc ?? media.src ?? '';

  const explicitLive = typeof media.isLive === 'function' ? media.isLive() : media.isLive;
  const isLive = Boolean(explicitLive !== undefined ? explicitLive : rawDur === Infinity);

  let dur = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : null;
  if (typeof media === 'object') {
    try {
      if (dur) {
        sharedLastKnownDurationMap.set(media, dur);
      } else {
        dur = sharedLastKnownDurationMap.get(media) ?? null;
      }
    } catch {}
  }

  const bufferedRanges = serializeTimeRanges(media.buffered);
  const seekableRanges = serializeTimeRanges(media.seekable);
  const bufferedEnd = bufferedRanges.length > 0 ? bufferedRanges[bufferedRanges.length - 1].end : 0;

  const isLoop = Boolean(media.loop);
  const isFullscreen =
    typeof document !== 'undefined' && Boolean(document.fullscreenElement && (document.fullscreenElement === media || document.fullscreenElement.contains?.(media)));
  const isPip = typeof document !== 'undefined' && document.pictureInPictureElement === media;

  const diag = getMediaDiagnostics(media);
  const isBuffering = Boolean(diag.isBuffering || (!isPaused && !isEnded && curReadyState > 0 && curReadyState < 3));
  const isStalled = Boolean(diag.isStalled);
  const autoplayBlocked = Boolean(diag.autoplayBlocked);

  const videoWidth = Number(media.videoWidth ?? 0) || 0;
  const videoHeight = Number(media.videoHeight ?? 0) || 0;
  const aspectRatio = videoWidth > 0 && videoHeight > 0 ? Number((videoWidth / videoHeight).toFixed(4)) : null;

  return {
    paused: isPaused,
    ended: isLive ? false : Boolean(isEnded || (dur && dur > 0 && curTime >= dur - 0.1)),
    isLive,
    currentTime: curTime,
    duration: dur,
    buffered: bufferedEnd,
    bufferedRanges,
    seekableRanges,
    volume: curVol,
    muted: curMuted,
    playbackRate: curRate,
    readyState: curReadyState,
    networkState: curNetworkState,
    isBuffering,
    isStalled,
    autoplayBlocked,
    videoWidth,
    videoHeight,
    aspectRatio,
    src: curSrc,
    loop: isLoop,
    repeat: isLoop ? 'one' : 'off',
    fullscreen: isFullscreen,
    pictureInPicture: isPip,
  };
}
