import { applyElementAttributes, createHiddenMountTarget } from '../core/dom-utils.js';
import { extractPrefixedOptions } from '../core/options-utils.js';
import { loadDailymotionSdk } from '../core/sdk-loader.js';

export const dailymotion = {
  name: 'dailymotion',
  async setup(options, { domKey }) {
    const dailymotionSdk = await loadDailymotionSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const video = options.id;
    if (!video) {
      throw new Error('[sremote:dailymotion] Missing required source option (id).');
    }

    const { targetNode, cleanup: cleanupTemp } = createHiddenMountTarget(options, domKey, 'dailymotion', width, height);

    const parsedStartTime = Number(options.startTime);
    const hasStartTime = Number.isFinite(parsedStartTime) && parsedStartTime > 0;
    const playerOptions = {
      video,
      ...(hasStartTime ? { startTime: parsedStartTime } : {}),
      params: { autoplay: options.autoplay ?? false, mute: options.muted ?? false },
      ...extractPrefixedOptions(options, 'dailymotion_'),
    };

    const targetId = targetNode.id || `sremote-dailymotion-${domKey}`;
    targetNode.id = targetId;

    const player = await dailymotionSdk.createPlayer(targetId, playerOptions);

    const iframe = (targetNode && typeof targetNode.querySelector === 'function' ? targetNode.querySelector('iframe') : null) || document.querySelector(`#${targetId} iframe`);
    const finalElement = iframe || targetNode;

    if (iframe) {
      applyElementAttributes(iframe, width, height, domKey);
    }
    if (targetNode) {
      applyElementAttributes(targetNode, width, height, domKey);
    }

    const destroy = () => {
      try {
        adapter.destroy();
      } catch {}
      try {
        if (player && typeof player.destroy === 'function') {
          player.destroy();
        }
      } catch {}
      cleanupTemp();
    };

    const dailymotionGlobal = dailymotionSdk || (typeof window !== 'undefined' ? window.dailymotion : null);
    let isPaused = true;
    let duration = 0;
    let currentTime = 0;
    let volume = 1;
    let isMuted = false;
    let qualities = [];
    let subtitles = [];

    const refreshTracks = () => {
      if (player && typeof player.getQualities === 'function') {
        Promise.resolve(player.getQualities())
          .then(quals => {
            qualities = Array.isArray(quals) ? quals : [];
          })
          .catch(() => {});
      }
      if (player && typeof player.getSubtitles === 'function') {
        Promise.resolve(player.getSubtitles())
          .then(subs => {
            subtitles = Array.isArray(subs) ? subs : [];
          })
          .catch(() => {});
      }
    };
    refreshTracks();

    const boundHandlers = [];
    const adapter = {
      interventions: { autoEmit: false },
      play() {
        player?.play?.();
      },
      pause() {
        player?.pause?.();
      },
      stop() {
        if (player && typeof player.pause === 'function' && typeof player.seek === 'function') {
          player.pause();
          player.seek(0);
        }
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        adapter.emit?.('seeking', { state: { paused: isPaused, currentTime: target, duration } });
        player?.seek?.(target);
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
        player?.setVolume?.(volume);
      },
      getMuted() {
        return isMuted;
      },
      setMuted(muted) {
        isMuted = Boolean(muted);
        player?.setMuted?.(isMuted);
      },
      paused() {
        return isPaused;
      },
      setQuality(level) {
        player?.setQuality?.(String(level));
      },
      setSubtitle(track) {
        player?.setSubtitle?.(track ? String(track) : 'off');
      },
      load(video) {
        if (!player) return;
        if (typeof player.loadContent === 'function') {
          const payload = typeof video === 'string' ? { video } : video;
          player.loadContent(payload);
        } else {
          player.load?.(video);
        }
        refreshTracks();
      },
      getState() {
        return { paused: isPaused, currentTime, duration, volume, muted: isMuted, qualities, subtitles };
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
      if (eventName && player && typeof player.on === 'function') {
        player.on(eventName, handler);
        boundHandlers.push([eventName, handler]);
      }
    };

    if (player && typeof player.on === 'function') {
      const events = dailymotionGlobal?.events || {};

      bindEvent(events.PLAYER_PLAY, () => {
        isPaused = false;
        adapter.emit?.('play', { state: { paused: false, currentTime, duration } });
      });

      bindEvent(events.PLAYER_PAUSE, () => {
        isPaused = true;
        adapter.emit?.('pause', { state: { paused: true, currentTime, duration } });
      });

      bindEvent(events.PLAYER_TIMEUPDATE, state => {
        currentTime = state?.videoTime ?? state?.time ?? currentTime;
        duration = state?.videoDuration ?? state?.duration ?? duration;
        adapter.emit?.('timeupdate', { state: { paused: isPaused, currentTime, duration } });
      });

      bindEvent(events.PLAYER_SEEKING, state => {
        currentTime = state?.videoTime ?? state?.time ?? currentTime;
        adapter.emit?.('seeking', { state: { paused: isPaused, currentTime, duration } });
      });

      bindEvent(events.PLAYER_SEEKED, state => {
        currentTime = state?.videoTime ?? state?.time ?? currentTime;
        adapter.emit?.('seeked', { state: { paused: isPaused, currentTime, duration } });
        adapter.emit?.('timeupdate', { state: { paused: isPaused, currentTime, duration } });
      });

      bindEvent(events.PLAYER_BUFFERING, () => {
        adapter.emit?.('buffering', { state: { paused: isPaused, currentTime, duration } });
      });

      bindEvent(events.PLAYER_END, () => {
        isPaused = true;
        adapter.emit?.('ended', { state: { paused: true, ended: true, currentTime: duration, duration } });
      });

      bindEvent(events.PLAYER_VOLUMECHANGE, state => {
        if (state?.volume !== undefined) volume = state.volume;
        if (state?.muted !== undefined) isMuted = state.muted;
        adapter.emit?.('volumechange', { state: { volume, muted: isMuted } });
      });
    }

    return { player, element: targetNode || finalElement, iframe: iframe || (targetNode?.tagName === 'IFRAME' ? targetNode : null), adapter, destroy };
  },
};
