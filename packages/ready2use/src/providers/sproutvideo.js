/**
 * @experimental Unverified B2B provider — written based on official SproutVideo documentation as-is.
 * NOTE: SproutVideo's Player API requires HTTPS and will not operate on `file://`.
 */
import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { loadSproutVideoSdk } from '../utils/sdk-loader.js';

function buildSproutVideoEmbedUrl(options) {
  let url;
  if (options.url && /^https?:\/\//i.test(String(options.url).trim())) {
    url = new URL(String(options.url).trim());
  } else {
    const videoId = options.videoId || options.id;
    const securityToken = options.securityToken || options.token;
    if (!videoId || !securityToken) {
      throw new Error('[sremote:sproutvideo] Missing required source option (url, or videoId + securityToken).');
    }
    url = new URL(`https://videos.sproutvideo.com/embed/${encodeURIComponent(videoId)}/${encodeURIComponent(securityToken)}`);
  }
  if (options.autoplay) url.searchParams.set('autoPlay', 'true');
  if (options.loop) url.searchParams.set('loop', 'true');
  return url.toString();
}

export const sproutvideo = {
  name: 'sproutvideo',
  experimental: true,
  async setup(options, { instanceId }) {
    const SV = await loadSproutVideoSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { tempNode, cleanup } = createTempNode(instanceId, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-sproutvideo-${instanceId}`;
    iframe.className = 'sproutvideo-player';
    iframe.allow = 'autoplay; fullscreen; encrypted-media';
    iframe.allowFullscreen = true;
    iframe.src = buildSproutVideoEmbedUrl(options);
    tempNode.appendChild(iframe);

    let player = null;
    if (SV?.Player) {
      const videoId = options.videoId || options.id;
      player = new SV.Player({ videoId, iframe });
      await new Promise(resolve => {
        const timer = setTimeout(resolve, options.timeout || 3500);
        player.bind?.('ready', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    cleanup();
    applyElementAttributes(iframe, width, height, instanceId);

    let isPlaying = false;
    let currentTime = 0;
    let duration = 0;
    let volume = 1;
    let muted = false;

    const getState = () => ({ paused: !isPlaying, currentTime, duration, volume: muted ? 0 : volume, muted, playbackRate: 1 });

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
        player?.seek?.(0);
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        currentTime = target;
        adapter.emit?.('seeking', { state: getState() });
        player?.seek?.(target);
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
        const nextVolume = Number(vol);
        if (!Number.isFinite(nextVolume)) return;
        volume = Math.min(1, Math.max(0, nextVolume));
        muted = volume === 0;
        player?.setVolume?.(volume);
        adapter.emit?.('volumechange', { state: getState() });
      },
      getMuted() {
        return muted;
      },
      setMuted(nextMuted) {
        muted = Boolean(nextMuted);
        player?.setVolume?.(muted ? 0 : volume || 1);
        adapter.emit?.('volumechange', { state: getState() });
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

    if (player && typeof player.bind === 'function') {
      player.bind('play', () => {
        isPlaying = true;
        adapter.emit?.('play', { state: getState() });
      });
      player.bind('pause', () => {
        isPlaying = false;
        adapter.emit?.('pause', { state: getState() });
      });
      player.bind('completed', () => {
        isPlaying = false;
        currentTime = duration;
        adapter.emit?.('ended', { state: { ...getState(), ended: true } });
      });
      player.bind('progress', e => {
        if (typeof e?.data?.time === 'number') currentTime = e.data.time;
        if (typeof e?.data?.duration === 'number') duration = e.data.duration;
        adapter.emit?.('timeupdate', { state: getState() });
      });
      player.bind('volume', e => {
        if (typeof e?.data?.volume === 'number') {
          volume = Math.min(1, Math.max(0, e.data.volume));
          muted = volume === 0;
        }
        adapter.emit?.('volumechange', { state: getState() });
      });
    }

    return {
      player,
      element: iframe,
      adapter,
      load(source) {
        const nextOpts = typeof source === 'string' ? { url: source } : { ...options, ...source };
        iframe.src = buildSproutVideoEmbedUrl(nextOpts);
      },
      destroy() {
        adapter.destroy();
        cleanup();
      },
    };
  },
};
