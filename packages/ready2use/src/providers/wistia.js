/**
 * @experimental Unverified B2B provider — written based on official Wistia documentation as-is.
 */
import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { loadWistiaSdk } from '../utils/sdk-loader.js';

function extractWistiaId(options) {
  const input = options.hashedId || options.videoId || options.id || options.url;
  if (!input) {
    throw new Error('[sremote:wistia] Missing required source option (hashedId, videoId, id, or url).');
  }
  const str = String(input).trim();
  const match = str.match(/wistia\.(?:com|net)\/(?:medias|embed\/iframe)\/([a-zA-Z0-9]+)/i);
  return match ? match[1] : str;
}

export const wistia = {
  name: 'wistia',
  experimental: true,
  async setup(options, { instanceId }) {
    await loadWistiaSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const hashedId = extractWistiaId(options);

    const { tempNode, cleanup } = createTempNode(instanceId, width, height);
    const el = document.createElement('div');
    el.id = `sremote-wistia-${instanceId}`;
    el.className = `wistia_embed wistia_async_${hashedId}`;
    el.style.width = '100%';
    el.style.height = '100%';
    tempNode.appendChild(el);

    let video = null;
    await new Promise(resolve => {
      const timer = setTimeout(resolve, options.timeout || 4000);
      window._wq = window._wq || [];
      window._wq.push({
        id: hashedId,
        onReady(v) {
          video = v;
          clearTimeout(timer);
          resolve();
        },
      });
    });

    cleanup();
    applyElementAttributes(el, width, height, instanceId);

    let isPlaying = false;
    let currentTime = 0;
    let duration = 0;
    let volume = 1;
    let muted = false;
    let playbackRate = 1;

    const getState = () => ({ paused: !isPlaying, currentTime, duration, volume: muted ? 0 : volume, muted, playbackRate });

    const adapter = {
      interventions: { autoEmit: false },
      play() {
        video?.play?.();
      },
      pause() {
        video?.pause?.();
      },
      stop() {
        video?.pause?.();
        video?.time?.(0);
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        currentTime = target;
        adapter.emit?.('seeking', { state: getState() });
        video?.time?.(target);
        adapter.emit?.('seeked', { state: getState() });
      },
      getCurrentTime() {
        return typeof video?.time === 'function' ? video.time() : currentTime;
      },
      getDuration() {
        return typeof video?.duration === 'function' ? video.duration() : duration;
      },
      getVolume() {
        return muted ? 0 : volume;
      },
      setVolume(vol) {
        const nextVolume = Number(vol);
        if (!Number.isFinite(nextVolume)) return;
        volume = Math.min(1, Math.max(0, nextVolume));
        muted = volume === 0;
        video?.volume?.(volume);
        adapter.emit?.('volumechange', { state: getState() });
      },
      getMuted() {
        return typeof video?.isMuted === 'function' ? video.isMuted() : muted;
      },
      setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        if (muted) video?.mute?.();
        else video?.unmute?.();
        adapter.emit?.('volumechange', { state: getState() });
      },
      getPlaybackRate() {
        return playbackRate;
      },
      setPlaybackRate(rate) {
        playbackRate = Number(rate) || 1;
        video?.playbackRate?.(playbackRate);
        adapter.emit?.('ratechange', { state: getState() });
      },
      paused() {
        return !isPlaying;
      },
      getState,
      destroy() {
        try {
          video?.remove?.();
        } catch {}
      },
    };

    if (video && typeof video.bind === 'function') {
      try {
        duration = Number(video.duration?.()) || 0;
        volume = Number(video.volume?.()) || 1;
      } catch {}
      video.bind('play', () => {
        isPlaying = true;
        adapter.emit?.('play', { state: getState() });
      });
      video.bind('pause', () => {
        isPlaying = false;
        adapter.emit?.('pause', { state: getState() });
      });
      video.bind('end', () => {
        isPlaying = false;
        currentTime = duration;
        adapter.emit?.('ended', { state: { ...getState(), ended: true } });
      });
      video.bind('secondchange', s => {
        currentTime = Number(s) || 0;
        duration = Number(video.duration?.()) || duration;
        adapter.emit?.('timeupdate', { state: getState() });
      });
      video.bind('volumechange', v => {
        const nextVolume = Number(v);
        if (!Number.isFinite(nextVolume)) return;
        volume = Math.min(1, Math.max(0, nextVolume));
        muted = volume === 0;
        adapter.emit?.('volumechange', { state: getState() });
      });
    }

    return {
      player: video,
      element: el,
      adapter,
      destroy() {
        adapter.destroy();
        cleanup();
      },
    };
  },
};
