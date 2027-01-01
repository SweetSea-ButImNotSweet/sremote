import { applyElementAttributes, createHiddenMountTarget } from '../core/dom-utils.js';
import { extractPrefixedOptions } from '../core/options-utils.js';
import { loadYouTubeIframeApi } from '../core/sdk-loader.js';

/**
 * Extracts YouTube video ID from URL or raw ID string.
 * @param {string} input
 * @returns {string}
 */
function extractYouTubeId(input) {
  if (!input) return input;
  const str = String(input).trim();
  const match = str.match(/(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/|v\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i);
  return match ? match[1] : str;
}

/**
 * Checks if the YouTube player state corresponds to playing or buffering.
 * @param {number} state
 * @param {any} [YT]
 * @returns {boolean}
 */
function isStatePlaying(state, YT) {
  return YT ? state === YT.PlayerState.PLAYING || state === YT.PlayerState.BUFFERING : state === 1 || state === 3;
}

/**
 * Helper to safely configure YouTube captions / subtitles track.
 * @param {any} player
 * @param {string|null} track
 */
function setCaptions(player, track) {
  if (!player) return;

  const isOff = !track || track === 'off';

  try {
    if (isOff) {
      if (typeof player.setOption === 'function') {
        player.setOption('captions', 'track', {});
        player.setOption('cc', 'track', {});
        player.setOption('captions', 'reload', true);
      }
      if (typeof player.unloadModule === 'function') {
        player.unloadModule('captions');
      }
    } else {
      if (typeof player.loadModule === 'function') {
        player.loadModule('captions');
      }
      if (typeof player.setOption === 'function') {
        const trackObj = { languageCode: String(track) };
        player.setOption('captions', 'track', trackObj);
        player.setOption('cc', 'track', trackObj);
        player.setOption('captions', 'reload', true);
      }
    }
  } catch {}
}

/**
 * Provider for YouTube IFrame API
 */
function createYouTubeAdapter(player, context) {
  const YT = typeof window !== 'undefined' ? window.YT : null;

  let lastKnownState = { paused: true, ended: false, isLive: false, currentTime: 0, duration: 0, volume: 1, muted: false, playbackRate: 1 };
  let timeupdateTimer = null;
  let isSeeking = false;
  let lastReportedTime = 0;
  let repeatMode = 'off';

  const isPlaying = () => {
    if (!player || typeof player.getPlayerState !== 'function') return false;
    return isStatePlaying(player.getPlayerState(), YT);
  };

  const detectIsLive = () => {
    try {
      if (context?.options?.isLive !== undefined) {
        return Boolean(context.options.isLive);
      }
      const videoData = player?.getVideoData?.();
      if (videoData && typeof videoData.isLive === 'boolean') {
        return videoData.isLive;
      }
      const dur = player?.getDuration ? player.getDuration() : 0;
      const cur = player?.getCurrentTime ? player.getCurrentTime() : 0;
      return dur === Infinity || (dur === 0 && cur > 0 && isPlaying());
    } catch {
      return false;
    }
  };

  const updateStateSnapshot = () => {
    try {
      if (player && typeof player.getPlayerState === 'function') {
        const pState = player.getPlayerState();
        const live = detectIsLive();
        lastKnownState.paused = !isPlaying();
        lastKnownState.isLive = live;
        lastKnownState.ended = live ? false : pState === 0;
        lastKnownState.currentTime = player.getCurrentTime ? player.getCurrentTime() : 0;
        lastKnownState.duration = player.getDuration ? player.getDuration() : 0;
        lastKnownState.volume = player.getVolume ? player.getVolume() / 100 : 1;
        lastKnownState.muted = player.isMuted ? player.isMuted() : false;
        lastKnownState.playbackRate = player.getPlaybackRate ? player.getPlaybackRate() : 1;
        if (typeof player.getAvailableQualityLevels === 'function') {
          const levels = player.getAvailableQualityLevels();
          if (Array.isArray(levels)) lastKnownState.qualities = levels;
        }
        if (typeof player.getOption === 'function') {
          const tracks = player.getOption('captions', 'tracklist');
          if (Array.isArray(tracks)) lastKnownState.subtitles = tracks;
        }
      }
    } catch {}
    return lastKnownState;
  };

  const notifySeeked = state => {
    if (isSeeking) {
      isSeeking = false;
      adapter.emit?.('seeked', { state });
    }
  };

  const startTimeupdate = () => {
    if (timeupdateTimer) return;
    timeupdateTimer = setInterval(() => {
      const state = updateStateSnapshot();
      const cur = state.currentTime || 0;

      // Detect user seeking natively via scrubber (jump > 1.5s)
      if (Math.abs(cur - lastReportedTime) > 1.5 && !isSeeking) {
        adapter.emit?.('seeking', { state });
        adapter.emit?.('seeked', { state });
      } else if (isSeeking) {
        notifySeeked(state);
      }

      lastReportedTime = cur;
      adapter.emit?.('timeupdate', { state });
    }, 250);
  };

  const stopTimeupdate = () => {
    if (timeupdateTimer) {
      clearInterval(timeupdateTimer);
      timeupdateTimer = null;
    }
  };

  const adapter = {
    interventions: { autoEmit: false },
    play() {
      if (player && typeof player.playVideo === 'function') {
        player.playVideo();
      }
    },
    pause() {
      if (player && typeof player.pauseVideo === 'function') {
        player.pauseVideo();
      }
    },
    stop() {
      if (player && typeof player.stopVideo === 'function') {
        player.stopVideo();
      }
    },
    setCurrentTime(seconds) {
      if (player && typeof player.seekTo === 'function') {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        isSeeking = true;
        const state = { ...updateStateSnapshot(), currentTime: target };
        adapter.emit?.('seeking', { state });
        player.seekTo(target, true);
      }
    },
    isLive() {
      return detectIsLive();
    },
    seekToLive() {
      if (player && typeof player.seekTo === 'function') {
        const liveEdge = player.getDuration ? Number(player.getDuration()) : 0;
        if (Number.isFinite(liveEdge) && liveEdge > 0) {
          isSeeking = true;
          const state = { ...updateStateSnapshot(), currentTime: liveEdge };
          adapter.emit?.('seeking', { state });
          player.seekTo(liveEdge, true);
        } else {
          player.playVideo?.();
        }
      }
    },
    getCurrentTime() {
      return player && typeof player.getCurrentTime === 'function' ? player.getCurrentTime() : 0;
    },
    getDuration() {
      return player && typeof player.getDuration === 'function' ? player.getDuration() : 0;
    },
    getVolume() {
      return player && typeof player.getVolume === 'function' ? player.getVolume() / 100 : 1;
    },
    setVolume(vol) {
      if (player && typeof player.setVolume === 'function') {
        const v = Number(vol);
        const norm = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
        player.setVolume(Math.round(norm * 100));
        const state = { ...updateStateSnapshot(), volume: norm };
        adapter.emit?.('volumechange', { state });
      }
    },
    getMuted() {
      return player && typeof player.isMuted === 'function' ? player.isMuted() : false;
    },
    setMuted(muted) {
      if (!player) return;
      const isMute = Boolean(muted);
      if (isMute) {
        player.mute?.();
      } else {
        player.unMute?.();
      }
      const state = { ...updateStateSnapshot(), muted: isMute };
      adapter.emit?.('volumechange', { state });
    },
    getPlaybackRate() {
      return player && typeof player.getPlaybackRate === 'function' ? player.getPlaybackRate() : 1;
    },
    setPlaybackRate(rate) {
      if (player && typeof player.setPlaybackRate === 'function') {
        const r = Number(rate);
        player.setPlaybackRate(r);
        const state = { ...updateStateSnapshot(), playbackRate: r };
        adapter.emit?.('ratechange', { state });
      }
    },
    paused() {
      return !isPlaying();
    },
    next() {
      if (player && typeof player.nextVideo === 'function') {
        player.nextVideo();
      }
    },
    previous() {
      if (player && typeof player.previousVideo === 'function') {
        player.previousVideo();
      }
    },
    repeat(mode) {
      repeatMode = mode === 'one' || mode === true ? 'one' : mode === 'all' ? 'all' : 'off';
      if (player && typeof player.setLoop === 'function') {
        player.setLoop(repeatMode === 'one' || repeatMode === 'all');
      }
    },
    setShuffle(enable) {
      if (player && typeof player.setShuffle === 'function') {
        player.setShuffle(Boolean(enable));
      }
    },
    setSubtitle(track) {
      setCaptions(player, track);
    },
    load(source) {
      if (player && typeof player.loadVideoById === 'function' && source) {
        player.loadVideoById(extractYouTubeId(source));
      }
    },
    getState() {
      return updateStateSnapshot();
    },
    destroy() {
      stopTimeupdate();
      if (player && typeof player.removeEventListener === 'function') {
        try {
          player.removeEventListener('onStateChange', onStateChange);
          player.removeEventListener('onPlaybackRateChange', onPlaybackRateChange);
        } catch {}
      }
    },
  };

  const onStateChange = event => {
    const state = updateStateSnapshot();
    const stateVal = event.data;

    // YT.PlayerState: PLAYING (1), PAUSED (2), ENDED (0), BUFFERING (3), CUED (5)
    if (stateVal === 1) {
      notifySeeked(state);
      startTimeupdate();
      adapter.emit?.('play', { state });
    } else if (stateVal === 2) {
      notifySeeked(state);
      stopTimeupdate();
      adapter.emit?.('pause', { state });
    } else if (stateVal === 0) {
      if (repeatMode === 'one') {
        try {
          player.seekTo(0, true);
          player.playVideo();
        } catch {}
        return;
      }
      notifySeeked(state);
      stopTimeupdate();
      adapter.emit?.('ended', { state: { ...state, paused: true, ended: true } });
    } else if (stateVal === 3) {
      adapter.emit?.('buffering', { state });
    }
  };

  const onPlaybackRateChange = event => {
    const rate = event?.data ?? (player.getPlaybackRate ? player.getPlaybackRate() : 1);
    const state = { ...updateStateSnapshot(), playbackRate: Number(rate) };
    adapter.emit?.('ratechange', { state });
  };

  if (player && typeof player.addEventListener === 'function') {
    player.addEventListener('onStateChange', onStateChange);
    player.addEventListener('onPlaybackRateChange', onPlaybackRateChange);
  }

  return adapter;
}

export const youtube = {
  name: 'youtube',
  async setup(options, context) {
    const { domKey } = context;
    const YT = await loadYouTubeIframeApi();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const videoId = extractYouTubeId(options.id || options.url);
    if (!videoId) {
      throw new Error('[sremote:youtube] Missing required source option (id or url)');
    }

    const { targetNode, cleanup: cleanupTemp } = createHiddenMountTarget(options, domKey, 'youtube', width, height);

    const playerVars = {
      enablejsapi: 1,
      origin: typeof window !== 'undefined' ? window.location.origin : undefined,
      ...(options.autoplay !== undefined ? { autoplay: options.autoplay ? 1 : 0 } : {}),
      ...(options.muted !== undefined ? { mute: options.muted ? 1 : 0 } : {}),
      ...(options.controls !== undefined ? { controls: options.controls ? 1 : 0 } : {}),
      ...(options.startTime !== undefined ? { start: Number(options.startTime) } : {}),
      ...(options.playlist ? { list: String(options.playlist) } : {}),
      ...(options.loop !== undefined ? { loop: options.loop ? 1 : 0, ...(!options.playlist && options.loop ? { playlist: videoId } : {}) } : {}),
      ...(options.color ? { color: options.color } : {}),
      ...extractPrefixedOptions(options, 'youtube_'),
    };

    return new Promise((resolve, reject) => {
      let player = null;

      player = new YT.Player(targetNode.id, {
        width,
        height,
        videoId,
        playerVars,
        events: {
          onReady: () => {
            const iframe = player.getIFrame ? player.getIFrame() : document.getElementById(targetNode.id);
            if (iframe) {
              applyElementAttributes(iframe, width, height, domKey);
            }

            const el = iframe || targetNode;
            const resolvedIframe = iframe || (targetNode?.tagName === 'IFRAME' ? targetNode : null);
            const buildResult = () => {
              const adapter = createYouTubeAdapter(player, { ...context, element: el, iframe: resolvedIframe });
              return {
                player,
                element: el,
                iframe: resolvedIframe,
                adapter,
                destroy: () => {
                  try {
                    adapter.destroy();
                  } catch {}
                  try {
                    if (player && typeof player.destroy === 'function') {
                      player.destroy();
                    }
                  } catch {}
                  cleanupTemp();
                },
              };
            };

            try {
              if (player.getDuration && player.getDuration() > 0) {
                resolve(buildResult());
                return;
              }
            } catch {}

            let isResolved = false;
            const completeResolve = () => {
              if (isResolved) return;
              isResolved = true;
              clearTimeout(timeoutTimer);
              resolve(buildResult());
            };

            const timeoutTimer = setTimeout(completeResolve, 1500);

            const onStateChange = ev => {
              const s = ev.data;
              if ([1, 2, 3, 5].includes(s)) {
                try {
                  player.removeEventListener('onStateChange', onStateChange);
                } catch {}
                completeResolve();
              }
            };

            try {
              player.addEventListener('onStateChange', onStateChange);
            } catch {
              completeResolve();
            }
          },
          onError: err => {
            cleanupTemp();
            reject(err);
          },
        },
      });
    });
  },
};
