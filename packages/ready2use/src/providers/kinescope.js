/**
 * @experimental Unverified B2B provider — written based on official Kinescope documentation as-is.
 */
import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { loadKinescopeSdk } from '../utils/sdk-loader.js';

function buildKinescopeEmbedUrl(options) {
  const input = options.videoId || options.id || options.url;
  if (!input) {
    throw new Error('[sremote:kinescope] Missing required source option (videoId, id, or url).');
  }
  const str = String(input).trim();
  if (/^https?:\/\//i.test(str)) {
    const u = new URL(str);
    if (u.hostname.includes('kinescope.io') && !u.pathname.startsWith('/embed/')) {
      u.pathname = `/embed${u.pathname}`;
    }
    return u.toString();
  }
  return `https://kinescope.io/embed/${encodeURIComponent(str)}`;
}

export const kinescope = {
  name: 'kinescope',
  experimental: true,
  async setup(options, { instanceId }) {
    const IframePlayer = await loadKinescopeSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { hiddenWrapper, tempNode, cleanup } = createTempNode(instanceId, width, height);

    const container = document.createElement('div');
    container.id = `sremote-kinescope-${instanceId}`;
    tempNode.appendChild(container);

    let player = null;
    if (IframePlayer?.create) {
      player = await IframePlayer.create(container.id, {
        url: buildKinescopeEmbedUrl(options),
        size: { width: '100%', height: '100%' },
        behavior: {
          autoPlay: Boolean(options.autoplay),
          muted: Boolean(options.muted),
          loop: Boolean(options.loop),
        },
      });
    }

    const element = tempNode.querySelector('iframe') || container;
    if (element.parentNode === hiddenWrapper) hiddenWrapper.removeChild(element);
    cleanup();
    applyElementAttributes(element, width, height, instanceId);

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
        player?.play?.();
      },
      pause() {
        player?.pause?.();
      },
      stop() {
        player?.pause?.();
        player?.seekTo?.(0);
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        currentTime = target;
        adapter.emit?.('seeking', { state: getState() });
        player?.seekTo?.(target);
        adapter.emit?.('seeked', { state: getState() });
      },
      getCurrentTime() {
        return currentTime;
      },
      getDuration() {
        return duration;
      },
      getVolume() {
        return muted ? 0 : volume;
      },
      setVolume(vol) {
        volume = Math.min(1, Math.max(0, Number(vol)));
        muted = volume === 0;
        player?.setVolume?.(volume);
        adapter.emit?.('volumechange', { state: getState() });
      },
      getMuted() {
        return muted;
      },
      setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        if (muted) player?.mute?.();
        else player?.unmute?.();
        adapter.emit?.('volumechange', { state: getState() });
      },
      getPlaybackRate() {
        return playbackRate;
      },
      setPlaybackRate(rate) {
        playbackRate = Number(rate) || 1;
        player?.setPlaybackRate?.(playbackRate);
        adapter.emit?.('ratechange', { state: getState() });
      },
      paused() {
        return !isPlaying;
      },
      getState,
      destroy() {
        try {
          player?.destroy?.();
        } catch {}
      },
    };

    if (player && typeof player.on === 'function') {
      const E = player.Events || {};
      player.on(E.Play || 'play', () => {
        isPlaying = true;
        adapter.emit?.('play', { state: getState() });
      });
      player.on(E.Pause || 'pause', () => {
        isPlaying = false;
        adapter.emit?.('pause', { state: getState() });
      });
      player.on(E.Ended || 'ended', () => {
        isPlaying = false;
        currentTime = duration;
        adapter.emit?.('ended', { state: { ...getState(), ended: true } });
      });
      player.on(E.TimeUpdate || 'timeupdate', e => {
        if (typeof e?.data?.currentTime === 'number') currentTime = e.data.currentTime;
        if (typeof e?.data?.duration === 'number') duration = e.data.duration;
        adapter.emit?.('timeupdate', { state: getState() });
      });
      player.on(E.VolumeChange || 'volumechange', e => {
        if (typeof e?.data?.volume === 'number') volume = e.data.volume;
        if (typeof e?.data?.muted === 'boolean') muted = e.data.muted;
        adapter.emit?.('volumechange', { state: getState() });
      });
    }

    return {
      player,
      element,
      adapter,
      destroy() {
        adapter.destroy();
        cleanup();
      },
    };
  },
};
