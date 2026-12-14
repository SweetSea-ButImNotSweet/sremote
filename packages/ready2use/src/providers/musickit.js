import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { loadMusicKitSdk } from '../utils/sdk-loader.js';

/**
 * Provider for Apple MusicKit JS v3 (Full API Controller).
 * Requires Apple Developer Token.
 */
export class AppleMusicKitProvider extends BaseProvider {
  constructor() {
    super('applemusickit');
  }

  async loadSdk() {
    return loadMusicKitSdk();
  }

  async initPlayer(options = {}) {
    const MusicKit = await this.loadSdk();

    if (!options.developerToken) {
      console.warn('[sremote:applemusickit] developerToken is required to configure Apple MusicKit JS.');
    }

    const config = {
      developerToken: options.developerToken || '',
      app: { name: options.appName || 'sremote App', build: options.appBuild || '1.0.0' },
      ...options.musicKitOptions,
    };

    let musicKitInstance;
    try {
      if (MusicKit.getInstance()) {
        musicKitInstance = MusicKit.getInstance();
      } else {
        musicKitInstance = await MusicKit.configure(config);
      }
    } catch {
      musicKitInstance = MusicKit.getInstance() || MusicKit;
    }

    // Auto load initial item/queue if provided
    if (options.song || options.album || options.playlist || options.url || options.id) {
      try {
        const item = options.song || options.album || options.playlist || options.url || options.id;
        if (typeof item === 'string') {
          await musicKitInstance.setQueue({ url: item });
        } else if (typeof item === 'object') {
          await musicKitInstance.setQueue(item);
        }
      } catch (err) {
        console.warn('[sremote:applemusickit] Failed to set initial queue:', err);
      }
    }

    return {
      player: musicKitInstance,
      element: null,
      iframe: null,
      destroy: () => {
        try {
          musicKitInstance?.stop?.();
        } catch {}
      },
    };
  }

  createAdapter(musicKitInstance) {
    const mk = musicKitInstance;
    let isPlaying = false;
    let duration = 0;
    let currentTime = 0;
    let volume = 1;
    let isMuted = false;

    const updateSnapshot = () => {
      try {
        if (mk) {
          isPlaying = Boolean(mk.isPlaying);
          currentTime = Number(mk.currentPlaybackTime) || 0;
          duration = Number(mk.currentPlaybackDuration) || 0;
          volume = typeof mk.volume === 'number' ? mk.volume : 1;
          isMuted = volume === 0;
        }
      } catch {}
      return { paused: !isPlaying, currentTime, duration, volume, muted: isMuted };
    };

    const adapter = {
      interventions: { autoEmit: false },
      async play() {
        return mk?.play?.();
      },
      async pause() {
        return mk?.pause?.();
      },
      async toggle() {
        const paused = typeof this.paused === 'function' ? this.paused() : !isPlaying;
        return paused ? this.play() : this.pause();
      },
      async stop() {
        return mk?.stop?.();
      },
      async setCurrentTime(seconds) {
        const target = Number(seconds);
        adapter.emit?.('seeking', { state: { ...updateSnapshot(), currentTime: target } });
        const res = await mk?.seekToTime?.(target);
        adapter.emit?.('seeked', { state: { ...updateSnapshot(), currentTime: target } });
        return res;
      },
      getCurrentTime() {
        return Number(mk?.currentPlaybackTime) || currentTime;
      },
      getDuration() {
        return Number(mk?.currentPlaybackDuration) || duration;
      },
      getVolume() {
        return typeof mk?.volume === 'number' ? mk.volume : volume;
      },
      setVolume(vol) {
        volume = Math.min(1, Math.max(0, Number(vol)));
        if (mk) {
          mk.volume = volume;
        }
        adapter.emit?.('volumechange', { state: { ...updateSnapshot(), volume } });
      },
      getMuted() {
        return isMuted;
      },
      setMuted(muted) {
        isMuted = Boolean(muted);
        if (mk) {
          if (typeof mk.mute === 'function' && typeof mk.unmute === 'function') {
            if (isMuted) mk.mute();
            else mk.unmute();
          } else {
            mk.volume = isMuted ? 0 : volume || 1;
          }
        }
        adapter.emit?.('volumechange', { state: { ...updateSnapshot(), muted: isMuted } });
      },
      paused() {
        return !isPlaying;
      },
      async next() {
        return mk?.skipToNextItem?.();
      },
      async previous() {
        return mk?.skipToPreviousItem?.();
      },
      async load(item) {
        if (!mk) return;
        if (typeof item === 'string') {
          return mk.setQueue({ url: item });
        }
        return mk.setQueue(item);
      },
      getState() {
        return updateSnapshot();
      },
      destroy() {
        try {
          if (mk && typeof mk.removeEventListener === 'function') {
            mk.removeEventListener('playbackStateDidChange', onPlaybackStateDidChange);
            mk.removeEventListener('playbackTimeDidChange', onPlaybackTimeDidChange);
            mk.removeEventListener('playbackDurationDidChange', onPlaybackDurationDidChange);
            mk.removeEventListener('queueItemDidChange', onQueueItemDidChange);
          }
        } catch {}
      },
    };

    const onPlaybackStateDidChange = event => {
      isPlaying = Boolean(mk?.isPlaying);
      const state = updateSnapshot();
      if (isPlaying) {
        adapter.emit?.('play', { state, event });
      } else {
        adapter.emit?.('pause', { state, event });
      }
    };

    const onPlaybackTimeDidChange = () => {
      const state = updateSnapshot();
      adapter.emit?.('timeupdate', { state });
    };

    const onPlaybackDurationDidChange = () => {
      adapter.emit?.('durationchange', { state: updateSnapshot() });
    };

    const onQueueItemDidChange = event => {
      adapter.emit?.('trackchange', { item: event.item, state: updateSnapshot() });
    };

    if (mk && typeof mk.addEventListener === 'function') {
      try {
        mk.addEventListener('playbackStateDidChange', onPlaybackStateDidChange);
        mk.addEventListener('playbackTimeDidChange', onPlaybackTimeDidChange);
        mk.addEventListener('playbackDurationDidChange', onPlaybackDurationDidChange);
        mk.addEventListener('queueItemDidChange', onQueueItemDidChange);
      } catch {}
    }

    return adapter;
  }
}

export const { provider: appleMusicKitProvider, facade: applemusickit } = defineProvider(AppleMusicKitProvider);
