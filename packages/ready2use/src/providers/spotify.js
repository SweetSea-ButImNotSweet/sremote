import { applyElementAttributes, createHiddenMountTarget } from '../core/dom-utils.js';
import { extractPrefixedOptions } from '../core/options-utils.js';
import { loadSpotifySdk } from '../core/sdk-loader.js';

function createSpotifyAdapter(EmbedController) {
  let isPaused = true;
  let position = 0;
  let duration = 0;
  let isSeeking = false;
  let lastReportedPosition = 0;

  const notifySeeked = state => {
    if (isSeeking) {
      isSeeking = false;
      adapter.emit?.('seeked', { state });
    }
  };

  const adapter = {
    interventions: { autoEmit: false },
    play() {
      if (typeof EmbedController?.resume === 'function') {
        return EmbedController.resume();
      }
      return EmbedController?.play?.();
    },
    pause() {
      return EmbedController?.pause?.();
    },
    toggle() {
      if (typeof EmbedController?.togglePlay === 'function') {
        return EmbedController.togglePlay();
      }
      return isPaused ? this.play() : this.pause();
    },
    stop() {
      if (EmbedController && typeof EmbedController.pause === 'function' && typeof EmbedController.seek === 'function') {
        EmbedController.pause();
        return EmbedController.seek(0);
      }
    },
    setCurrentTime(seconds) {
      if (typeof EmbedController?.seek !== 'function') return;
      const target = Number(seconds);
      if (!Number.isFinite(target)) return;
      isSeeking = true;
      adapter.emit?.('seeking', { state: { paused: isPaused, currentTime: target, duration } });
      return EmbedController.seek(target);
    },
    getCurrentTime() {
      return position;
    },
    getDuration() {
      return duration;
    },
    paused() {
      return isPaused;
    },
    load(uri) {
      return EmbedController?.loadUri?.(uri);
    },
    getState() {
      return { paused: isPaused, currentTime: position, duration };
    },
  };

  if (EmbedController && typeof EmbedController.addListener === 'function') {
    EmbedController.addListener('playback_started', e => {
      isPaused = false;
      position = (e?.data?.position || 0) / 1000;
      duration = (e?.data?.duration || 0) / 1000;
      const state = { paused: false, currentTime: position, duration };
      notifySeeked(state);
      adapter.emit?.('play', { state });
      adapter.emit?.('timeupdate', { state });
    });

    EmbedController.addListener('playback_update', e => {
      isPaused = Boolean(e?.data?.isPaused);
      position = (e?.data?.position || 0) / 1000;
      duration = (e?.data?.duration || 0) / 1000;
      const state = { paused: isPaused, currentTime: position, duration };

      if (Math.abs(position - lastReportedPosition) > 2 && !isSeeking) {
        adapter.emit?.('seeking', { state });
        adapter.emit?.('seeked', { state });
      } else if (isSeeking) {
        notifySeeked(state);
      }

      lastReportedPosition = position;
      adapter.emit?.('timeupdate', { state });
      if (isPaused) {
        adapter.emit?.('pause', { state });
      }
    });
  }

  return adapter;
}

export const spotify = {
  name: 'spotify',
  async setup(options, { domKey }) {
    const IFrameAPI = await loadSpotifySdk();
    const width = options.width || '100%';
    const height = options.height || (options.theme === 'dark' ? '152' : '352');
    const uri = options.id || options.url;
    if (!uri) {
      throw new Error('[sremote:spotify] Missing required source option (id or url).');
    }

    const { targetNode, cleanup: cleanupTemp } = createHiddenMountTarget(options, domKey, 'spotify', width, height);

    return new Promise((resolve, reject) => {
      let isResolved = false;

      const finish = EmbedController => {
        if (isResolved) return;
        isResolved = true;

        const iframe =
          (targetNode && typeof targetNode.querySelector === 'function' ? targetNode.querySelector('iframe') : null) ||
          document.querySelector(`#sremote-spotify-${domKey} iframe`) ||
          targetNode;

        if (iframe) {
          applyElementAttributes(iframe, width, height, domKey);
        }

        resolve({
          player: EmbedController,
          element: targetNode || iframe,
          iframe: iframe?.tagName === 'IFRAME' ? iframe : null,
          adapter: createSpotifyAdapter(EmbedController),
          destroy: () => {
            try {
              if (EmbedController && typeof EmbedController.destroy === 'function') {
                EmbedController.destroy();
              }
            } catch {}
            cleanupTemp();
          },
        });
      };

      try {
        IFrameAPI.createController(targetNode, { uri, width, height, ...extractPrefixedOptions(options, 'spotify_') }, EmbedController => {
          finish(EmbedController);
        });

        setTimeout(() => {
          if (!isResolved) {
            finish(null);
          }
        }, options.timeout || 3500);
      } catch (err) {
        cleanupTemp();
        reject(err);
      }
    });
  },
};
