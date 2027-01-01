export { hasMediaSource, isValidMedia } from '../dom/dom-hunter.js';

/**
 * Evaluates standard capabilities for a media element or adapter.
 *
 * @param {HTMLMediaElement|Object} target
 * @returns {import('../public.d.ts').SRemoteCapabilities}
 */
export function evaluateCapabilities(target) {
  if (!target) {
    return {
      play: false,
      pause: false,
      toggle: false,
      stop: false,
      seek: false,
      volume: false,
      muted: false,
      speed: false,
      playbackRate: false,
      fullscreen: false,
      quality: false,
      subtitles: false,
      shuffle: false,
      repeat: false,
      next: false,
      previous: false,
      load: false,
      hasAdapter: false,
      hasNative: false,
      hasMediaSession: false,
    };
  }

  const hasNative = typeof HTMLMediaElement !== 'undefined' && target instanceof HTMLMediaElement;
  const hasFn = fn => typeof target[fn] === 'function';

  const isRaw = target.mode === 'raw';
  const allowPolyfill = !isRaw && target.interventions?.polyfill !== false;

  const detected = {
    play: hasNative || hasFn('play'),
    pause: hasNative || hasFn('pause'),
    toggle: hasFn('toggle') || (allowPolyfill && (hasNative || (hasFn('play') && hasFn('pause')))),
    stop: hasFn('stop') || (allowPolyfill && (hasNative || hasFn('pause'))),
    seek: hasNative || hasFn('seek') || hasFn('seekTo') || hasFn('setCurrentTime'),
    volume: hasNative || hasFn('volume') || hasFn('setVolume'),
    muted: hasNative || hasFn('mute') || hasFn('setMuted') || (allowPolyfill && (hasFn('volume') || hasFn('setVolume'))),
    speed: hasNative || hasFn('speed') || hasFn('setSpeed') || hasFn('setPlaybackRate'),
    playbackRate: hasNative || hasFn('setPlaybackRate'),
    fullscreen:
      (hasNative &&
        typeof document !== 'undefined' &&
        Boolean(document.fullscreenEnabled || target.requestFullscreen || target.webkitRequestFullscreen || target.webkitEnterFullscreen)) ||
      hasFn('requestFullscreen') ||
      hasFn('fullscreen'),
    quality: hasFn('setQuality'),
    subtitles: Boolean(hasNative && target.textTracks?.length > 0) || hasFn('setSubtitle') || Array.isArray(target?.subtitles),
    shuffle: hasFn('setShuffle') || hasFn('shuffle'),
    repeat: hasNative || hasFn('setRepeat') || hasFn('repeat'),
    next: hasFn('next'),
    previous: hasFn('previous'),
    load: hasNative || hasFn('load'),
    hasAdapter: !hasNative,
    hasNative,
    hasMediaSession: false,
  };

  return target.capabilities && typeof target.capabilities === 'object' ? { ...detected, ...target.capabilities } : detected;
}
