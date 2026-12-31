import { applyElementAttributes, createTempNode } from '../core/dom-utils.js';
import { loadPeerTubeSdk } from '../utils/sdk-loader.js';

function normalizePeerTubeEmbedUrl(url) {
  if (!url) {
    throw new Error('[sremote:peertube] Missing required source option (videoUrl, url, or videoId).');
  }
  let embedUrl = url;
  if (embedUrl.includes('/videos/watch/')) {
    embedUrl = embedUrl.replace('/videos/watch/', '/videos/embed/');
  }
  if (!embedUrl.includes('/videos/embed/')) {
    embedUrl = `https://peertube.tv/videos/embed/${url}`;
  }
  const urlObj = new URL(embedUrl, typeof window !== 'undefined' ? window.location.origin : 'https://peertube.tv');
  urlObj.searchParams.set('api', '1');
  return urlObj.toString();
}

export const peertube = {
  name: 'peertube',
  async setup(options, { instanceId }) {
    const PeerTubePlayer = await loadPeerTubeSdk();
    const width = options.width || '100%';
    const height = options.height || '100%';
    const videoUrl = options.videoUrl || options.url || options.videoId;

    const { tempNode, cleanup } = createTempNode(instanceId, width, height);

    const iframe = document.createElement('iframe');
    iframe.id = `sremote-peertube-${instanceId}`;
    iframe.allow = 'autoplay; fullscreen; encrypted-media';
    iframe.allowFullscreen = true;
    iframe.src = normalizePeerTubeEmbedUrl(videoUrl);

    tempNode.appendChild(iframe);

    let player = null;
    if (PeerTubePlayer) {
      player = new PeerTubePlayer(iframe);
      await Promise.race([player.ready, new Promise(resolve => setTimeout(resolve, options.timeout || 3500))]);
    }

    cleanup();

    applyElementAttributes(iframe, width, height, instanceId);

    const destroy = () => {
      try {
        adapter.destroy();
        cleanup();
      } catch {}
    };

    let isPlaying = false;
    let duration = 0;
    let currentTime = 0;
    let volume = 1;
    let isMuted = false;
    let playbackRate = 1;

    // Prefetch values
    if (player) {
      player
        .getDuration?.()
        ?.then?.(d => {
          duration = d || 0;
        })
        ?.catch?.(() => {});
      player
        .getVolume?.()
        ?.then?.(v => {
          volume = v || 1;
        })
        ?.catch?.(() => {});
      player
        .getPlaybackRate?.()
        ?.then?.(r => {
          playbackRate = r || 1;
        })
        ?.catch?.(() => {});
    }

    const adapter = {
      interventions: { autoEmit: false },
      play() {
        player?.play?.()?.catch?.(() => {});
      },
      pause() {
        player?.pause?.()?.catch?.(() => {});
      },
      stop() {
        if (player) {
          player.pause?.()?.catch?.(() => {});
          player.seek?.(0)?.catch?.(() => {});
        }
      },
      setCurrentTime(seconds) {
        const target = Number(seconds);
        adapter.emit?.('seeking', { state: { paused: !isPlaying, currentTime: target, duration, volume, playbackRate } });
        player
          ?.seek?.(target)
          ?.then?.(() => {
            currentTime = target;
            adapter.emit?.('seeked', { state: { paused: !isPlaying, currentTime: target, duration, volume, playbackRate } });
          })
          ?.catch?.(() => {});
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
        const nextVolume = Number(vol);
        if (!Number.isFinite(nextVolume)) return;
        volume = Math.min(1, Math.max(0, nextVolume));
        isMuted = volume === 0;
        player?.setVolume?.(volume)?.catch?.(() => {});
        adapter.emit?.('volumechange', { state: { volume, muted: isMuted } });
      },
      getMuted() {
        return isMuted;
      },
      setMuted(muted) {
        isMuted = Boolean(muted);
        if (isMuted) {
          player?.setVolume?.(0)?.catch?.(() => {});
          adapter.emit?.('volumechange', { state: { volume: 0, muted: true } });
        } else {
          const v = volume || 1;
          player?.setVolume?.(v)?.catch?.(() => {});
          adapter.emit?.('volumechange', { state: { volume: v, muted: false } });
        }
      },
      getPlaybackRate() {
        return playbackRate;
      },
      setPlaybackRate(rate) {
        playbackRate = Number(rate);
        player?.setPlaybackRate?.(playbackRate)?.catch?.(() => {});
        adapter.emit?.('ratechange', { state: { playbackRate } });
      },
      paused() {
        return !isPlaying;
      },
      getState() {
        return { paused: !isPlaying, currentTime, duration, volume, muted: isMuted, playbackRate };
      },
      destroy() {
        if (player && typeof player.removeEventListener === 'function') {
          try {
            player.removeEventListener('playbackStatusChange', onStatusChange);
            player.removeEventListener('playbackStatusUpdate', onStatusUpdate);
          } catch {}
        }
      },
    };

    const onStatusChange = status => {
      if (status === 'playing') {
        isPlaying = true;
        adapter.emit?.('play', { state: { paused: false, currentTime, duration } });
      } else if (status === 'paused') {
        isPlaying = false;
        adapter.emit?.('pause', { state: { paused: true, currentTime, duration } });
      } else if (status === 'ended') {
        isPlaying = false;
        adapter.emit?.('ended', { state: { paused: true, ended: true, currentTime: duration, duration } });
      }
    };

    const onStatusUpdate = data => {
      if (typeof data?.position === 'number') currentTime = data.position;
      if (typeof data?.duration === 'number') duration = data.duration;
      if (typeof data?.volume === 'number') volume = data.volume;
      if (typeof data?.playbackRate === 'number') playbackRate = data.playbackRate;
      adapter.emit?.('timeupdate', { state: { paused: !isPlaying, currentTime, duration } });
    };

    if (player && typeof player.addEventListener === 'function') {
      player.addEventListener('playbackStatusChange', onStatusChange);
      player.addEventListener('playbackStatusUpdate', onStatusUpdate);
    }

    return { player, element: iframe, adapter, destroy };
  },
};
