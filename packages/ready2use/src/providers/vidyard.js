/**
 * @experimental Unverified B2B provider — written based on official Vidyard documentation as-is.
 */
import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { loadVidyardSdk } from '../utils/sdk-loader.js';

function extractVidyardUuid(options) {
  const input = options.uuid || options.videoId || options.id || options.url;
  if (!input) {
    throw new Error('[sremote:vidyard] Missing required source option (uuid, videoId, id, or url).');
  }
  const str = String(input).trim();
  const match = str.match(/vidyard\.com\/(?:watch|embed)\/([a-zA-Z0-9_-]+)/i);
  return match ? match[1] : str;
}

export const vidyard = {
  name: 'vidyard',
  experimental: true,
  async setup(options, { instanceId }) {
    const vidyardEmbed = await loadVidyardSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const uuid = extractVidyardUuid(options);

    const { tempNode, cleanup } = createTempNode(instanceId, width, height);
    const img = document.createElement('img');
    img.id = `sremote-vidyard-${instanceId}`;
    img.className = 'vidyard-player-embed';
    img.src = `https://play.vidyard.com/${encodeURIComponent(uuid)}.jpg`;
    img.setAttribute('data-uuid', uuid);
    img.setAttribute('data-v', '4');
    img.setAttribute('data-type', options.type || 'inline');
    img.style.width = '100%';
    img.style.margin = 'auto';
    img.style.display = 'block';
    tempNode.appendChild(img);

    let player = null;
    await new Promise(resolve => {
      const timer = setTimeout(resolve, options.timeout || 4000);
      if (vidyardEmbed?.api?.addReadyListener) {
        vidyardEmbed.api.addReadyListener((_data, p) => {
          if (!player && (!p?.uuid || p.uuid === uuid)) {
            player = p;
            clearTimeout(timer);
            resolve();
          }
        }, uuid);
        try {
          vidyardEmbed.api.renderDOMPlayers?.();
        } catch {}
      } else {
        clearTimeout(timer);
        resolve();
      }
    });

    cleanup();
    applyElementAttributes(img, width, height, instanceId);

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
        return typeof player?.currentTime === 'function' ? player.currentTime() : currentTime;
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
          if (player && vidyardEmbed?.api?.destroyPlayer) {
            vidyardEmbed.api.destroyPlayer(player);
          }
        } catch {}
      },
    };

    if (player && typeof player.on === 'function') {
      duration = Number(player.metadata?.length_in_seconds) || 0;
      player.on('play', () => {
        isPlaying = true;
        adapter.emit?.('play', { state: getState() });
      });
      player.on('pause', () => {
        isPlaying = false;
        adapter.emit?.('pause', { state: getState() });
      });
      player.on('playerComplete', () => {
        isPlaying = false;
        currentTime = duration;
        adapter.emit?.('ended', { state: { ...getState(), ended: true } });
      });
      player.on('timeupdate', t => {
        if (typeof t === 'number') currentTime = t;
        adapter.emit?.('timeupdate', { state: getState() });
      });
      player.on('volumeChange', v => {
        if (typeof v === 'number') {
          volume = Math.min(1, Math.max(0, v));
          muted = volume === 0;
        }
        adapter.emit?.('volumechange', { state: getState() });
      });
    }

    return {
      player,
      element: img,
      adapter,
      destroy() {
        adapter.destroy();
        cleanup();
      },
    };
  },
};
