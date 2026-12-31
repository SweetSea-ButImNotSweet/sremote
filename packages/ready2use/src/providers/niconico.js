import { applyElementAttributes, waitForIframeHandshake } from '../core/dom-utils.js';

export const niconico = {
  name: 'niconico',
  async setup(options, { instanceId }) {
    const width = options.width || '100%';
    const height = options.height || '100%';
    const watchId = options.watchId || options.videoId || options.id;
    if (!watchId) {
      throw new Error('[sremote:niconico] Missing required source option (watchId, videoId, or id).');
    }
    const playerId = `niconico-player-${instanceId}`;

    const iframe = document.createElement('iframe');
    iframe.id = playerId;
    iframe.allow = 'autoplay; encrypted-media; fullscreen';
    iframe.allowFullscreen = true;
    iframe.src = `https://embed.nicovideo.jp/watch/${watchId}?jsapi=1&playerId=${playerId}&autoplay=${options.autoplay ? 1 : 0}`;
    iframe.referrerPolicy = 'no-referrer-when-downgrade';

    applyElementAttributes(iframe, width, height, instanceId);

    await waitForIframeHandshake({
      iframe,
      origin: 'https://embed.nicovideo.jp',
      predicate: data => data?.playerId === playerId && (data?.eventName === 'loadComplete' || data?.eventName === 'playerMetadataChange'),
      timeoutMs: options.timeout || 4000,
    });

    let duration = 0;
    let currentTime = 0;
    let isPlaying = false;
    let volume = 1;
    let isMuted = false;
    let repeatMode = 'off';
    const parsedStartTime = Number(options.startTime);
    let pendingStartTime = Number.isFinite(parsedStartTime) && parsedStartTime > 0 ? parsedStartTime : null;

    function sendToNico(eventName, data = {}) {
      if (iframe?.contentWindow) {
        iframe.contentWindow.postMessage({ sourceConnectorType: 1, playerId, eventName, data }, 'https://embed.nicovideo.jp');
      }
    }

    const adapter = {
      interventions: { autoEmit: false },
      play() {
        sendToNico('play');
      },
      pause() {
        sendToNico('pause');
      },
      stop() {
        sendToNico('pause');
        sendToNico('seek', { time: 0 });
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        currentTime = target;
        adapter.emit?.('seeking', { state: { paused: !isPlaying, currentTime, duration, volume, muted: isMuted } });
        sendToNico('seek', { time: target * 1000 });
        adapter.emit?.('seeked', { state: { paused: !isPlaying, currentTime, duration, volume, muted: isMuted } });
      },
      getVolume() {
        return volume;
      },
      setVolume(vol) {
        const v = Number(vol);
        if (!Number.isFinite(v)) return;
        volume = Math.min(1, Math.max(0, v));
        isMuted = volume === 0;
        sendToNico('volumeChange', { volume });
        adapter.emit?.('volumechange', { state: { paused: !isPlaying, currentTime, duration, volume, muted: isMuted } });
      },
      setMuted(muted) {
        isMuted = Boolean(muted);
        sendToNico('mute', { mute: isMuted });
        adapter.emit?.('volumechange', { state: { paused: !isPlaying, currentTime, duration, volume, muted: isMuted } });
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
      repeat(mode) {
        repeatMode = mode === 'one' || mode === true ? 'one' : 'off';
      },
      getState() {
        return { paused: !isPlaying, currentTime, duration, volume, muted: isMuted };
      },
      destroy() {
        if (typeof window !== 'undefined') {
          window.removeEventListener('message', messageHandler);
        }
      },
    };

    const messageHandler = e => {
      if (e.origin !== 'https://embed.nicovideo.jp') return;
      let msgData = e.data;
      if (typeof msgData === 'string') {
        try {
          msgData = JSON.parse(msgData);
        } catch {
          return;
        }
      }
      if (msgData?.playerId !== playerId) return;

      const { eventName, data } = msgData;

      if (eventName === 'loadComplete') {
        if (data?.videoInfo?.lengthInSeconds) {
          duration = data.videoInfo.lengthInSeconds;
        }
        if (pendingStartTime !== null) {
          sendToNico('seek', { time: pendingStartTime * 1000 });
          pendingStartTime = null;
        }
      } else if (eventName === 'playerMetadataChange') {
        if (data?.duration !== undefined) duration = data.duration / 1000;
        if (data?.currentTime !== undefined) {
          currentTime = data.currentTime / 1000;
          adapter.emit?.('timeupdate', { state: { paused: !isPlaying, currentTime, duration } });
        }
      } else if (eventName === 'playerStatusChange') {
        if (data?.playerStatus === 2) {
          // Playing
          isPlaying = true;
          adapter.emit?.('play', { state: { paused: false, currentTime, duration } });
        } else if (data?.playerStatus === 3) {
          // Paused
          isPlaying = false;
          adapter.emit?.('pause', { state: { paused: true, currentTime, duration } });
        } else if (data?.playerStatus === 4) {
          if (repeatMode === 'one') {
            adapter.setCurrentTime(0);
            adapter.play();
            return;
          }
          // Ended
          isPlaying = false;
          adapter.emit?.('ended', { state: { paused: true, ended: true, currentTime: duration, duration } });
        }
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('message', messageHandler);
    }

    return { player: { iframe, playerId }, element: iframe, adapter };
  },
};
