import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { createHiddenMountTarget, applyElementAttributes } from '../core/dom-utils.js';
import { loadDailymotionSdk } from '../utils/sdk-loader.js';

/**
 * Provider for Dailymotion Player SDK
 */
export class DailymotionProvider extends BaseProvider {
  constructor() {
    super('dailymotion');
  }

  async loadSdk() {
    return loadDailymotionSdk();
  }

  async initPlayer(options, instanceId) {
    const dailymotion = await this.loadSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const video = options.video || options.videoId;
    if (!video) {
      throw new Error('[sremote:dailymotion] Missing required source option (video or videoId).');
    }

    const { targetNode, cleanup: cleanupTemp } = createHiddenMountTarget(options, instanceId, 'dailymotion', width, height);

    const playerOptions = { video, params: { autoplay: options.autoplay ?? false, mute: options.mute ?? options.muted ?? false, ...options.params }, ...options.playerOptions };

    // Dailymotion createPlayer expects container ID string (e.g. "sremote-dailymotion-xxx") or target selector
    const targetId = targetNode.id || `sremote-dailymotion-${instanceId}`;
    targetNode.id = targetId;

    const player = await dailymotion.createPlayer(targetId, playerOptions);

    const iframe = (targetNode && typeof targetNode.querySelector === 'function' ? targetNode.querySelector('iframe') : null) || document.querySelector(`#${targetId} iframe`);

    const finalElement = options.container ? iframe || targetNode : iframe || targetNode;

    if (iframe) {
      applyElementAttributes(iframe, width, height, instanceId);
    }
    if (targetNode) {
      applyElementAttributes(targetNode, width, height, instanceId);
    }

    return {
      player,
      element: targetNode || finalElement,
      iframe: iframe || (targetNode?.tagName === 'IFRAME' ? targetNode : null),
      destroy: () => {
        try {
          if (player && typeof player.destroy === 'function') {
            player.destroy();
          }
        } catch {}
        cleanupTemp();
      },
    };
  }

  createAdapter(player) {
    const dailymotion = typeof window !== 'undefined' ? window.dailymotion : null;
    let isPaused = true;
    let duration = 0;
    let currentTime = 0;
    let volume = 1;
    let isMuted = false;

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
        volume = Number(vol);
        player?.setVolume?.(Math.min(1, Math.max(0, volume)));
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
      async getQualities() {
        if (player && typeof player.getQualities === 'function') {
          try {
            const quals = await player.getQualities();
            return Array.isArray(quals) ? quals : [];
          } catch {
            return [];
          }
        }
        return [];
      },
      setSubtitle(track) {
        player?.setSubtitle?.(track ? String(track) : 'off');
      },
      async getSubtitles() {
        if (player && typeof player.getSubtitles === 'function') {
          try {
            const subs = await player.getSubtitles();
            return Array.isArray(subs) ? subs : [];
          } catch {
            return [];
          }
        }
        return [];
      },
      load(video) {
        if (!player) return;
        if (typeof player.loadContent === 'function') {
          const payload = typeof video === 'string' ? { video } : video;
          player.loadContent(payload);
        } else {
          player.load?.(video);
        }
      },
      getState() {
        return { paused: isPaused, currentTime, duration, volume, muted: isMuted };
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

    const boundHandlers = [];
    const bindEvent = (eventName, handler) => {
      if (eventName && player && typeof player.on === 'function') {
        player.on(eventName, handler);
        boundHandlers.push([eventName, handler]);
      }
    };

    if (player && typeof player.on === 'function') {
      const events = dailymotion?.events || {};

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

    return adapter;
  }
}

export const { provider: dailymotionProvider, facade: dailymotion } = defineProvider(DailymotionProvider);
