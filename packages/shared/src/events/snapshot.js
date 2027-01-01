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
function getMediaDiagnostics(media) {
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
    return ranges.map(r => ({ start: Number(r?.start ?? 0), end: Number(r?.end ?? 0) })).filter(r => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end >= r.start);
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

function serializeTextTracks(trackList) {
  if (!trackList?.length) return undefined;
  const tracks = [];
  for (let i = 0; i < trackList.length; i++) {
    const track = trackList[i];
    if (!track) continue;
    tracks.push({
      id: track.id || String(i),
      label: track.label || track.language || `Track ${i + 1}`,
      language: track.language || '',
      ...(track.kind ? { kind: track.kind } : {}),
      ...(track.mode ? { mode: track.mode } : {}),
    });
  }
  return tracks;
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
  const aspectRatio = raw.aspectRatio !== undefined ? raw.aspectRatio : videoWidth > 0 && videoHeight > 0 ? Number((videoWidth / videoHeight).toFixed(4)) : null;

  const bufferedRanges = serializeTimeRanges(raw.bufferedRanges ?? media?.buffered);
  const seekableRanges = serializeTimeRanges(raw.seekableRanges ?? media?.seekable);
  const qualities = Array.isArray(raw.qualities) ? raw.qualities : Array.isArray(media?.qualities) ? media.qualities : undefined;
  const subtitles = Array.isArray(raw.subtitles) ? raw.subtitles : Array.isArray(media?.subtitles) ? media.subtitles : serializeTextTracks(media?.textTracks);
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
    ...(qualities !== undefined ? { qualities } : {}),
    ...(subtitles !== undefined ? { subtitles } : {}),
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

  if (typeof media.getState === 'function') {
    try {
      const adapterState = media.getState();
      if (adapterState && typeof adapterState === 'object' && typeof adapterState.then !== 'function') {
        return normalizeMediaSnapshot(adapterState, media);
      }
      return adapterState;
    } catch {}
  }

  const rawDur = media.duration;
  const curTime = media.currentTime ?? 0;
  const isPaused = typeof media.paused === 'function' ? media.paused() : Boolean(media.paused ?? true);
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

  const isLoop = Boolean(media.loop);
  const isFullscreen =
    typeof document !== 'undefined' && Boolean(document.fullscreenElement && (document.fullscreenElement === media || document.fullscreenElement.contains?.(media)));

  return normalizeMediaSnapshot(
    {
      paused: isPaused,
      ended: isLive ? false : Boolean(media.ended || (dur && dur > 0 && curTime >= dur - 0.1)),
      isLive,
      currentTime: curTime,
      duration: dur,
      volume: media.volume ?? 1,
      muted: media.muted ?? false,
      playbackRate: media.playbackRate ?? 1,
      readyState: media.readyState ?? 0,
      networkState: media.networkState ?? 0,
      src: media.currentSrc ?? media.src ?? '',
      loop: isLoop,
      repeat: isLoop ? 'one' : 'off',
      fullscreen: isFullscreen,
    },
    media,
  );
}
