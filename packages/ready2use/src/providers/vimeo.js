import { applyElementAttributes } from '../core/dom-utils.js';
import { extractPrefixedOptions } from '../core/options-utils.js';
import { loadVimeoSdk } from '../core/sdk-loader.js';

export const vimeo = {
  name: 'vimeo',
  async setup(options, { domKey }) {
    const Vimeo = await loadVimeoSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const rawId = options.id || options.url;
    if (!rawId) {
      throw new Error('[sremote:vimeo] Missing required source option (id or url).');
    }

    let videoId = null;
    if (typeof rawId === 'number') {
      videoId = String(rawId);
    } else if (typeof rawId === 'string') {
      const match = rawId.match(/video\/(\d+)/) || rawId.match(/vimeo\.com\/(\d+)/) || rawId.match(/^(\d+)$/);
      if (match) {
        videoId = match[1];
      } else {
        videoId = rawId.replace(/^https?:\/\/[^/]+\//, '').replace(/[/?#].*$/, '');
      }
    }
    if (!videoId) {
      throw new Error('[sremote:vimeo] Invalid Vimeo video identifier.');
    }

    const autoplay = options.autoplay ? 1 : 0;
    const muted = options.muted ? 1 : 0;
    const loop = options.loop ? 1 : 0;

    const embedUrl = new URL(`https://player.vimeo.com/video/${videoId}`);
    embedUrl.searchParams.set('autoplay', String(autoplay));
    embedUrl.searchParams.set('muted', String(muted));
    embedUrl.searchParams.set('loop', String(loop));
    embedUrl.searchParams.set('api', '1');
    if (options.color) embedUrl.searchParams.set('color', String(options.color).replace(/^#/, ''));

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-vimeo-${domKey}`;
    iframe.src = embedUrl.toString();
    iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
    iframe.allowFullscreen = true;
    iframe.style.border = 'none';

    applyElementAttributes(iframe, width, height, domKey);

    const vimeoExtra = extractPrefixedOptions(options, 'vimeo_');
    const player = Object.keys(vimeoExtra).length > 0 ? new Vimeo.Player(iframe, vimeoExtra) : new Vimeo.Player(iframe);

    await Promise.race([player.ready().catch(() => {}), new Promise(resolve => setTimeout(resolve, options.timeout || 3000))]);

    const destroy = () => {
      try {
        adapter.destroy();
      } catch {}
      try {
        if (player && typeof player.destroy === 'function') {
          player.destroy();
        }
      } catch {}
    };

    let isPaused = true;
    let duration = 0;
    let currentTime = 0;
    let volume = 1;
    let isMuted = false;
    let playbackRate = 1;
    let qualities = [];
    let subtitles = [];

    const refreshTracks = () => {
      if (player && typeof player.getQualities === 'function') {
        player
          .getQualities()
          .then(quals => {
            qualities = Array.isArray(quals) ? quals.map(q => q.id || q.label || String(q)) : [];
          })
          .catch(() => {});
      }
      if (player && typeof player.getTextTracks === 'function') {
        player
          .getTextTracks()
          .then(tracks => {
            subtitles = Array.isArray(tracks) ? tracks : [];
          })
          .catch(() => {});
      }
    };

    // Prefetch duration & tracks
    if (player && typeof player.getDuration === 'function') {
      player
        .getDuration()
        .then(d => {
          duration = d || 0;
        })
        .catch(() => {});
    }
    refreshTracks();

    const boundHandlers = [];
    const adapter = {
      interventions: { autoEmit: false },
      play() {
        player?.play?.()?.catch?.(() => {});
      },
      pause() {
        player?.pause?.()?.catch?.(() => {});
      },
      stop() {
        if (player && typeof player.pause === 'function' && typeof player.setCurrentTime === 'function') {
          player
            .pause()
            .then(() => player.setCurrentTime(0))
            .catch(() => {});
        }
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        player?.setCurrentTime?.(target)?.catch?.(() => {});
      },
      getCurrentTime() {
        return currentTime;
      },
      getDuration() {
        return duration;
      },
      getVolume() {
        return volume;
      },
      setVolume(vol) {
        const nextVolume = Number(vol);
        if (!Number.isFinite(nextVolume)) return;
        volume = Math.min(1, Math.max(0, nextVolume));
        player?.setVolume?.(volume)?.catch?.(() => {});
      },
      getMuted() {
        return isMuted;
      },
      setMuted(muted) {
        isMuted = Boolean(muted);
        player?.setMuted?.(isMuted)?.catch?.(() => {});
      },
      getPlaybackRate() {
        return playbackRate;
      },
      setPlaybackRate(rate) {
        playbackRate = Number(rate);
        player?.setPlaybackRate?.(playbackRate)?.catch?.(() => {});
      },
      paused() {
        return isPaused;
      },
      repeat(mode) {
        const loop = mode === 'one' || mode === 'all' || mode === true;
        player?.setLoop?.(loop)?.catch?.(() => {});
      },
      setQuality(level) {
        player?.setQuality?.(String(level))?.catch?.(() => {});
      },
      setSubtitle(track) {
        if (!player) return;
        if (!track || track === 'off') {
          player.disableTextTrack?.()?.catch?.(() => {});
        } else {
          player.enableTextTrack?.(String(track))?.catch?.(() => {});
        }
      },
      load(videoId) {
        player
          ?.loadVideo?.(videoId)
          ?.then?.(() => refreshTracks())
          ?.catch?.(() => {});
      },
      getState() {
        return { paused: isPaused, currentTime, duration, volume, muted: isMuted, playbackRate, qualities, subtitles };
      },
      destroy() {
        if (player && typeof player.off === 'function') {
          for (const [ev, fn] of boundHandlers) {
            try {
              player.off(ev, fn);
            } catch {}
          }
        }
        boundHandlers.length = 0;
      },
    };

    const bindEvent = (eventName, handler) => {
      if (player && typeof player.on === 'function') {
        player.on(eventName, handler);
        boundHandlers.push([eventName, handler]);
      }
    };

    if (player && typeof player.on === 'function') {
      bindEvent('play', () => {
        isPaused = false;
        adapter.emit?.('play', { state: { paused: false, currentTime, duration } });
      });

      bindEvent('pause', () => {
        isPaused = true;
        adapter.emit?.('pause', { state: { paused: true, currentTime, duration } });
      });

      bindEvent('timeupdate', data => {
        currentTime = data.seconds || 0;
        duration = data.duration || duration;
        adapter.emit?.('timeupdate', { state: { paused: isPaused, currentTime, duration } });
      });

      bindEvent('seeking', data => {
        currentTime = data.seconds || 0;
        duration = data.duration || duration;
        adapter.emit?.('seeking', { state: { paused: isPaused, currentTime, duration } });
      });

      bindEvent('seeked', data => {
        currentTime = data.seconds || 0;
        adapter.emit?.('seeked', { state: { paused: isPaused, currentTime, duration } });
        adapter.emit?.('timeupdate', { state: { paused: isPaused, currentTime, duration } });
      });

      bindEvent('ended', () => {
        isPaused = true;
        adapter.emit?.('ended', { state: { paused: true, ended: true, currentTime: duration, duration } });
      });

      bindEvent('volumechange', data => {
        if (typeof data.volume === 'number') volume = data.volume;
        if (typeof data.muted === 'boolean') isMuted = data.muted;
        adapter.emit?.('volumechange', { state: { volume, muted: isMuted } });
      });

      bindEvent('playbackratechange', data => {
        if (typeof data?.playbackRate === 'number') playbackRate = data.playbackRate;
        adapter.emit?.('ratechange', { state: { playbackRate } });
      });

      bindEvent('bufferstart', () => {
        adapter.emit?.('buffering', { state: { paused: isPaused, currentTime, duration, isBuffering: true } });
      });

      bindEvent('bufferend', () => {
        adapter.emit?.('buffered', { state: { paused: isPaused, currentTime, duration, isBuffering: false } });
      });
    }

    return { player, element: iframe, adapter, destroy };
  },
};
