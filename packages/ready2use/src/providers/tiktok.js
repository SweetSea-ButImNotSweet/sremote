import { BaseProvider, defineProvider } from '../core/base-provider.js';
import { applyElementAttributes, waitForIframeHandshake } from '../core/dom-utils.js';

/**
 * Extracts TikTok video ID from URL or raw ID string.
 * @param {string} input
 * @returns {string}
 */
function extractTikTokId(input) {
  if (!input) return '6718335390845095173';
  const str = String(input).trim();
  const match = str.match(/video\/(\d+)/i);
  return match ? match[1] : str;
}

/**
 * Provider for TikTok Official Embed Player API (v1)
 */
export class TikTokProvider extends BaseProvider {
  constructor() {
    super('tiktok');
  }

  async initPlayer(options, instanceId) {
    const width = options.width || '100%';
    const height = options.height || '600px';
    const videoId = extractTikTokId(options.videoId || options.id || options.url);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-tiktok-${instanceId}`;
    iframe.allow = 'autoplay; fullscreen; encrypted-media';
    iframe.allowFullscreen = true;
    iframe.src = `https://www.tiktok.com/player/v1/${videoId}?music_info=${options.musicInfo !== false ? 1 : 0}&description=${options.description !== false ? 1 : 0}&autoplay=${options.autoplay ? 1 : 0}`;

    applyElementAttributes(iframe, width, height, instanceId);

    // Wait for TikTok postMessage handshake or iframe load
    await waitForIframeHandshake({
      iframe,
      origin: 'https://www.tiktok.com',
      predicate: data => Boolean(data?.['x-tiktok-player']),
      timeoutMs: options.timeout || 4000,
    });

    return { player: { iframe }, element: iframe, iframe, destroy: () => {} };
  }

  createAdapter(playerInfo, context) {
    const iframe = context?.iframe || playerInfo?.iframe;
    let isPlaying = false;
    let isMuted = false;
    let currentTime = 0;
    let duration = 0;

    function sendToTikTok(type, value) {
      if (iframe?.contentWindow) {
        const payload = { 'x-tiktok-player': true, type };
        if (value !== undefined) payload.value = value;
        iframe.contentWindow.postMessage(payload, 'https://www.tiktok.com');
      }
    }

    const adapter = {
      interventions: { autoEmit: false },
      play() {
        sendToTikTok('play');
      },
      pause() {
        sendToTikTok('pause');
      },
      stop() {
        sendToTikTok('pause');
        sendToTikTok('seekTo', 0);
      },
      setCurrentTime(seconds) {
        sendToTikTok('seekTo', Number(seconds));
      },
      getVolume() {
        return isMuted ? 0 : 1;
      },
      setVolume(vol) {
        if (Number(vol) <= 0) {
          adapter.setMuted(true);
        } else if (isMuted) {
          adapter.setMuted(false);
        }
      },
      getMuted() {
        return isMuted;
      },
      setMuted(m) {
        isMuted = m !== undefined ? Boolean(m) : !isMuted;
        sendToTikTok(isMuted ? 'mute' : 'unMute');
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
      getState() {
        return { paused: !isPlaying, currentTime, duration, muted: isMuted };
      },
      destroy() {
        if (typeof window !== 'undefined') {
          window.removeEventListener('message', messageHandler);
        }
      },
    };

    const messageHandler = e => {
      if (e.origin !== 'https://www.tiktok.com') return;
      let data = e.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data?.['x-tiktok-player']) return;

      const { type, value } = data;

      if (type === 'onStateChange') {
        // 0: ended, 1: playing, 2: paused, 3: buffering
        if (value === 1) {
          isPlaying = true;
          adapter.emit?.('play', { state: { paused: false, currentTime, duration } });
        } else if (value === 2) {
          isPlaying = false;
          adapter.emit?.('pause', { state: { paused: true, currentTime, duration } });
        } else if (value === 0) {
          isPlaying = false;
          adapter.emit?.('ended', { state: { paused: true, ended: true, currentTime: duration, duration } });
        }
      } else if (type === 'onCurrentTime') {
        if (value) {
          if (typeof value.currentTime === 'number') currentTime = value.currentTime;
          if (typeof value.duration === 'number') duration = value.duration;
          adapter.emit?.('timeupdate', { state: { paused: !isPlaying, currentTime, duration } });
        }
      } else if (type === 'onMute') {
        isMuted = Boolean(value);
        adapter.emit?.('volumechange', { state: { muted: isMuted } });
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('message', messageHandler);
    }

    return adapter;
  }
}

export const { provider: tiktokProvider, facade: tiktok } = defineProvider(TikTokProvider);
