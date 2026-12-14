import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { applyElementAttributes } from '../core/dom-utils.js';
import { loadMixcloudSdk } from '../utils/sdk-loader.js';

/**
 * Provider for Mixcloud Widget API
 */
export class MixcloudProvider extends BaseProvider {
  constructor() {
    super('mixcloud');
  }

  async loadSdk() {
    return loadMixcloudSdk();
  }

  async initPlayer(options, instanceId) {
    const Mixcloud = await this.loadSdk();
    const width = options.width || '100%';
    const height = options.height || (options.mini ? '60' : '120');
    const feed = options.feed || options.url;
    if (!feed) {
      throw new Error('[sremote:mixcloud] Missing required source option (feed or url).');
    }
    const autoPlay = options.autoplay ?? options.auto_play ?? false;
    const mini = options.mini ?? true;
    const hideCover = options.hideCover ?? true;
    const light = options.light ?? true;

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-mixcloud-${instanceId}`;
    iframe.allow = 'autoplay';
    iframe.src = `https://player-widget.mixcloud.com/widget/iframe/?feed=${encodeURIComponent(feed)}&hide_cover=${hideCover ? 1 : 0}&mini=${mini ? 1 : 0}&light=${light ? 1 : 0}&autoplay=${autoPlay ? 1 : 0}`;

    applyElementAttributes(iframe, width, height, instanceId);

    // Mixcloud PlayerWidget requires the iframe to be in the active DOM tree to receive postMessage
    if (options.container) {
      options.container.appendChild(iframe);
    }

    const widget = Mixcloud.PlayerWidget(iframe);

    if (widget?.ready) {
      await Promise.race([widget.ready.catch?.(() => {}) || widget.ready, new Promise(resolve => setTimeout(resolve, options.timeout || 3000))]);
    }

    return { player: widget, element: iframe, iframe, destroy: () => {} };
  }

  createAdapter(widget) {
    let isPlaying = false;
    let duration = 0;
    let currentTime = 0;

    if (widget && typeof widget.getDuration === 'function') {
      widget
        .getDuration()
        .then(d => {
          duration = d || 0;
        })
        .catch(() => {});
    }

    const adapter = {
      interventions: { autoEmit: false },
      play() {
        if (widget && typeof widget.play === 'function') {
          isPlaying = true;
          return widget.play();
        }
      },
      pause() {
        if (widget && typeof widget.pause === 'function') {
          isPlaying = false;
          return widget.pause();
        }
      },
      toggle() {
        if (widget && typeof widget.togglePlay === 'function') {
          return widget.togglePlay();
        }
        return isPlaying ? this.pause() : this.play();
      },
      stop() {
        if (widget && typeof widget.pause === 'function' && typeof widget.seek === 'function') {
          isPlaying = false;
          widget.pause();
          return widget.seek(0);
        }
      },
      setCurrentTime(seconds) {
        if (widget && typeof widget.seek === 'function') {
          return widget.seek(Number(seconds));
        }
      },
      getCurrentTime() {
        return currentTime;
      },
      getDuration() {
        return duration;
      },
      paused() {
        return !isPlaying;
      },
      load(feed) {
        if (widget && typeof widget.load === 'function') {
          return widget.load(feed, true);
        }
      },
      getState() {
        return { paused: !isPlaying, currentTime, duration };
      },
      destroy() {
        for (const [evObj, fn] of boundHandlers) {
          try {
            evObj?.off?.(fn);
          } catch {}
        }
        boundHandlers.length = 0;
      },
    };

    const boundHandlers = [];
    const bindEvent = (evObj, fn) => {
      if (evObj && typeof evObj.on === 'function') {
        evObj.on(fn);
        boundHandlers.push([evObj, fn]);
      }
    };

    if (widget?.events) {
      bindEvent(widget.events.play, () => {
        isPlaying = true;
        adapter.emit?.('play', { state: { paused: false, currentTime, duration } });
      });

      bindEvent(widget.events.pause, () => {
        isPlaying = false;
        adapter.emit?.('pause', { state: { paused: true, currentTime, duration } });
      });

      bindEvent(widget.events.progress, (pos, dur) => {
        currentTime = pos || 0;
        if (dur) duration = dur;
        adapter.emit?.('timeupdate', { state: { paused: !isPlaying, currentTime, duration } });
      });

      bindEvent(widget.events.ended, () => {
        isPlaying = false;
        adapter.emit?.('ended', { state: { paused: true, ended: true, currentTime: duration, duration } });
      });
    }

    return adapter;
  }
}

export const { provider: mixcloudProvider, facade: mixcloud } = defineProvider(MixcloudProvider);
