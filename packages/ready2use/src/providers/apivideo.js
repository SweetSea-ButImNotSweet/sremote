/**
 * @experimental Unverified B2B provider — written based on official api.video documentation as-is.
 */
import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { loadApiVideoSdk } from '../core/sdk-loader.js';

function buildApiVideoEmbedUrl(options) {
  const input = options.id || options.url;
  if (!input) {
    throw new Error('[sremote:apivideo] Missing required source option (id or url).');
  }
  const str = String(input).trim();
  if (/^https?:\/\//i.test(str)) return str;
  const kind = options.isLive ? 'live' : 'vod';
  const url = new URL(`https://embed.api.video/${kind}/${encodeURIComponent(str)}`);
  if (options.autoplay) url.searchParams.set('autoplay', '1');
  if (options.muted) url.searchParams.set('muted', '1');
  if (options.loop) url.searchParams.set('loop', '1');
  return url.toString();
}

export const apivideo = {
  name: 'apivideo',
  experimental: true,
  async setup(options, { domKey }) {
    const PlayerSdk = await loadApiVideoSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const { tempNode, cleanup } = createTempNode(domKey, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-apivideo-${domKey}`;
    iframe.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
    iframe.allowFullscreen = true;
    iframe.src = buildApiVideoEmbedUrl(options);
    tempNode.appendChild(iframe);

    let player = null;
    if (PlayerSdk) {
      player = new PlayerSdk(`#${iframe.id}`);
      await new Promise(resolve => {
        const timer = setTimeout(resolve, options.timeout || 3500);
        player.addEventListener?.('ready', () => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    cleanup();
    applyElementAttributes(iframe, width, height, domKey);

    const isLive = Boolean(options.isLive);
    let isPlaying = false;
    let currentTime = 0;
    let duration = 0;
    let volume = 1;
    let muted = false;

    const getState = () => ({ paused: !isPlaying, isLive, currentTime, duration, volume: muted ? 0 : volume, muted, playbackRate: 1 });

    const adapter = {
      interventions: { autoEmit: false },
      isLive() {
        return isLive;
      },
      play() {
        player?.play?.();
      },
      pause() {
        player?.pause?.();
      },
      stop() {
        player?.pause?.();
        player?.setCurrentTime?.(0);
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        if (!Number.isFinite(target)) return;
        currentTime = target;
        adapter.emit?.('seeking', { state: getState() });
        player?.setCurrentTime?.(target);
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
        if (muted) player?.mute?.();
        else player?.unmute?.();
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

    if (player && typeof player.addEventListener === 'function') {
      player
        .getDuration?.()
        ?.then?.(d => {
          if (typeof d === 'number') duration = d;
        })
        ?.catch?.(() => {});
      player.addEventListener('play', () => {
        isPlaying = true;
        adapter.emit?.('play', { state: getState() });
      });
      player.addEventListener('pause', () => {
        isPlaying = false;
        adapter.emit?.('pause', { state: getState() });
      });
      player.addEventListener('ended', () => {
        isPlaying = false;
        currentTime = duration;
        adapter.emit?.('ended', { state: { ...getState(), ended: true } });
      });
      player.addEventListener('timeupdate', e => {
        if (typeof e?.currentTime === 'number') currentTime = e.currentTime;
        adapter.emit?.('timeupdate', { state: getState() });
      });
      player.addEventListener('volumechange', e => {
        if (typeof e?.volume === 'number') {
          volume = Math.min(1, Math.max(0, e.volume));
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
        const nextOpts = typeof source === 'string' ? { id: source } : { ...options, ...source };
        iframe.src = buildApiVideoEmbedUrl(nextOpts);
      },
      destroy() {
        adapter.destroy();
        cleanup();
      },
    };
  },
};
