/**
 * @experimental Unverified B2B provider — written based on official VdoCipher documentation as-is.
 */
import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { loadVdoCipherSdk } from '../core/sdk-loader.js';

function buildVdoCipherEmbedUrl(options) {
  if (options.url && /^https?:\/\//i.test(String(options.url).trim())) {
    return String(options.url).trim();
  }
  const { vdocipher_otp: otp, vdocipher_playbackInfo: playbackInfo } = options;
  if (!otp || !playbackInfo) {
    throw new Error('[sremote:vdocipher] Missing required source option (url, or vdocipher_otp + vdocipher_playbackInfo).');
  }
  const url = new URL('https://player.vdocipher.com/v2/');
  url.searchParams.set('otp', String(otp));
  url.searchParams.set('playbackInfo', String(playbackInfo));
  return url.toString();
}

export const vdocipher = {
  name: 'vdocipher',
  experimental: true,
  async setup(options, { domKey }) {
    const VdoPlayer = await loadVdoCipherSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { tempNode, cleanup } = createTempNode(domKey, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-vdocipher-${domKey}`;
    iframe.allow = 'encrypted-media; autoplay; fullscreen';
    iframe.allowFullscreen = true;
    iframe.src = buildVdoCipherEmbedUrl(options);
    tempNode.appendChild(iframe);

    let player = null;
    if (VdoPlayer?.getInstance) {
      player = VdoPlayer.getInstance(iframe);
    }

    cleanup();
    applyElementAttributes(iframe, width, height, domKey);

    let isPlaying = false;
    let currentTime = 0;
    let duration = 0;
    let volume = 1;
    let muted = false;
    let playbackRate = 1;

    const v = player?.video;
    const getState = () => ({ paused: !isPlaying, currentTime, duration, volume: muted ? 0 : volume, muted, playbackRate });

    const adapter = {
      interventions: { autoEmit: false },
      play() {
        v?.play?.();
      },
      pause() {
        v?.pause?.();
      },
      stop() {
        v?.pause?.();
        if (v) v.currentTime = 0;
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        currentTime = target;
        adapter.emit?.('seeking', { state: getState() });
        if (v) v.currentTime = target;
        adapter.emit?.('seeked', { state: getState() });
      },
      getCurrentTime() {
        return typeof v?.currentTime === 'number' ? v.currentTime : currentTime;
      },
      getDuration() {
        return typeof v?.duration === 'number' ? v.duration : duration;
      },
      getVolume() {
        return muted ? 0 : volume;
      },
      setVolume(vol) {
        const nextVolume = Number(vol);
        if (!Number.isFinite(nextVolume)) return;
        volume = Math.min(1, Math.max(0, nextVolume));
        muted = volume === 0;
        if (v) v.volume = volume;
        adapter.emit?.('volumechange', { state: getState() });
      },
      getMuted() {
        return Boolean(v?.muted ?? muted);
      },
      setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        if (v) v.muted = muted;
        adapter.emit?.('volumechange', { state: getState() });
      },
      getPlaybackRate() {
        return typeof v?.playbackRate === 'number' ? v.playbackRate : playbackRate;
      },
      setPlaybackRate(rate) {
        playbackRate = Number(rate) || 1;
        if (v) v.playbackRate = playbackRate;
        adapter.emit?.('ratechange', { state: getState() });
      },
      paused() {
        return !isPlaying;
      },
      getState,
      destroy() {},
    };

    if (v && typeof v.addEventListener === 'function') {
      v.addEventListener('play', () => {
        isPlaying = true;
        adapter.emit?.('play', { state: getState() });
      });
      v.addEventListener('pause', () => {
        isPlaying = false;
        adapter.emit?.('pause', { state: getState() });
      });
      v.addEventListener('ended', () => {
        isPlaying = false;
        currentTime = duration;
        adapter.emit?.('ended', { state: { ...getState(), ended: true } });
      });
      v.addEventListener('timeupdate', () => {
        if (typeof v.currentTime === 'number') currentTime = v.currentTime;
        if (typeof v.duration === 'number') duration = v.duration;
        adapter.emit?.('timeupdate', { state: getState() });
      });
      v.addEventListener('volumechange', () => {
        if (typeof v.volume === 'number') volume = v.volume;
        muted = Boolean(v.muted);
        adapter.emit?.('volumechange', { state: getState() });
      });
    }

    return {
      player,
      element: iframe,
      adapter,
      load(source) {
        const nextOpts = typeof source === 'string' ? { url: source } : { ...options, ...source };
        iframe.src = buildVdoCipherEmbedUrl(nextOpts);
      },
      destroy() {
        adapter.destroy();
        cleanup();
      },
    };
  },
};
