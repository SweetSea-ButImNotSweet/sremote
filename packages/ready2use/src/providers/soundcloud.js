import { applyElementAttributes } from '../core/dom-utils.js';
import { loadSoundCloudSdk } from '../utils/sdk-loader.js';

function normalizeSoundCloudTrackUrl(rawUrl) {
  const trimmed = String(rawUrl).trim();
  const vocaDbMatch = trimmed.match(/^(?:https?:\/\/soundcloud\.com\/)?\d+\s+(.+)$/i);
  if (vocaDbMatch) {
    return `https://soundcloud.com/${vocaDbMatch[1].trim()}`;
  }
  if (/^(?:https?:\/\/soundcloud\.com\/)?\d+$/i.test(trimmed)) {
    return `https://api.soundcloud.com/tracks/${trimmed.replace(/^https?:\/\/soundcloud\.com\//i, '')}`;
  }
  return trimmed;
}

export const soundcloud = {
  name: 'soundcloud',
  async setup(options, { instanceId }) {
    const SC = await loadSoundCloudSdk();
    const width = options.width || '100%';
    const height = options.height || (options.visual ? '300' : '166');
    const trackUrl = options.trackUrl || options.url;
    if (!trackUrl) {
      throw new Error('[sremote:soundcloud] Missing required source option (trackUrl or url).');
    }
    const normalizedTrackUrl = normalizeSoundCloudTrackUrl(trackUrl);
    const autoPlay = options.autoplay ?? options.auto_play ?? false;
    const visual = options.visual ?? false;

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-sc-${instanceId}`;
    iframe.allow = 'autoplay';
    iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(normalizedTrackUrl)}&color=${encodeURIComponent(options.color || '#ff5500')}&auto_play=${autoPlay}&visual=${visual}&hide_cover=${Boolean(options.hideCover)}&show_teaser=${Boolean(options.showTeaser)}#sremote_id=${instanceId}`;

    applyElementAttributes(iframe, width, height, instanceId);

    if (options.container && iframe.parentNode !== options.container) {
      options.container.appendChild(iframe);
    }

    const widget = SC.Widget(iframe);

    await new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, 2000);
      if (SC?.Widget?.Events?.READY) {
        widget.bind(SC.Widget.Events.READY, done);
      } else {
        done();
      }
    });

    const destroy = () => {
      try {
        if (widget && typeof widget.unbind === 'function' && SC?.Widget?.Events) {
          const events = [SC.Widget.Events.READY, SC.Widget.Events.PLAY, SC.Widget.Events.PAUSE, SC.Widget.Events.PLAY_PROGRESS, SC.Widget.Events.SEEK, SC.Widget.Events.FINISH];
          events.forEach(ev => widget.unbind(ev));
        }
      } catch {}
    };

    let isPlaying = false;
    let duration = 0;
    let currentTime = 0;
    let volume = 1;
    let repeatMode = 'off';

    if (widget && typeof widget.getDuration === 'function') {
      widget.getDuration(d => {
        duration = (d || 0) / 1000;
      });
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
        if (widget && typeof widget.toggle === 'function') {
          return widget.toggle();
        }
        return isPlaying ? this.pause() : this.play();
      },
      stop() {
        if (widget && typeof widget.pause === 'function' && typeof widget.seekTo === 'function') {
          widget.pause();
          isPlaying = false;
          return widget.seekTo(0);
        }
      },
      setCurrentTime(seconds) {
        if (widget && typeof widget.seekTo === 'function') {
          const targetSec = Number(seconds);
          adapter.emit?.('seeking', { state: { ...adapter.getState(), currentTime: targetSec } });
          return widget.seekTo(targetSec * 1000);
        }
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
        const v = Number(vol);
        volume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
        if (widget && typeof widget.setVolume === 'function') {
          widget.setVolume(Math.round(volume * 100));
          adapter.emit?.('volumechange', { state: { ...adapter.getState(), volume } });
        }
      },
      paused() {
        return !isPlaying;
      },
      repeat(mode) {
        repeatMode = mode === 'one' || mode === true ? 'one' : mode === 'all' ? 'all' : 'off';
      },
      next() {
        if (widget && typeof widget.next === 'function') {
          return widget.next();
        }
      },
      previous() {
        if (widget && typeof widget.prev === 'function') {
          return widget.prev();
        }
      },
      load(trackUrl, options = {}) {
        if (widget && typeof widget.load === 'function') {
          return widget.load(normalizeSoundCloudTrackUrl(trackUrl), options);
        }
      },
      getState() {
        return { paused: !isPlaying, currentTime, duration, volume, muted: volume === 0 };
      },
    };

    const events = SC?.Widget?.Events;
    if (events && widget && typeof widget.bind === 'function') {
      if (events.PLAY) {
        widget.bind(events.PLAY, () => {
          isPlaying = true;
          adapter.emit?.('play', { state: { paused: false, currentTime, duration } });
        });
      }

      if (events.PAUSE) {
        widget.bind(events.PAUSE, () => {
          isPlaying = false;
          adapter.emit?.('pause', { state: { paused: true, currentTime, duration } });
        });
      }

      if (events.PLAY_PROGRESS) {
        widget.bind(events.PLAY_PROGRESS, data => {
          currentTime = (data?.currentPosition || 0) / 1000;
          if (data?.duration) duration = data.duration / 1000;
          adapter.emit?.('timeupdate', { state: { paused: !isPlaying, currentTime, duration } });
        });
      }

      if (events.SEEK) {
        widget.bind(events.SEEK, data => {
          currentTime = (data?.currentPosition || 0) / 1000;
          adapter.emit?.('seeked', { state: { paused: !isPlaying, currentTime, duration } });
          adapter.emit?.('timeupdate', { state: { paused: !isPlaying, currentTime, duration } });
        });
      }

      if (events.FINISH) {
        widget.bind(events.FINISH, () => {
          if (repeatMode === 'one') {
            widget.seekTo(0);
            widget.play();
            return;
          }
          isPlaying = false;
          adapter.emit?.('ended', { state: { paused: true, ended: true, currentTime: duration, duration } });
        });
      }
    }

    return { player: widget, element: iframe, adapter, destroy };
  },
};
