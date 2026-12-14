import { ref, watch, onMounted, onBeforeUnmount } from 'vue';
import { withBase } from 'vitepress';
import { getProviderPresets } from './recipesData.js';

/**
 * Client-only SRemote player runtime composable for the Playground.
 */
export function useSRemoteRuntime(currentPlatformId, playerMountRef, dict) {
  const statusText = ref('');
  const statusConnected = ref(false);
  const currentTime = ref(0);
  const duration = ref(100);
  const isSeeking = ref(false);
  const volume = ref(1);
  const playbackRate = ref(1);

  let sdkMod = null;
  let ready2useMod = null;
  let activeSession = null;
  let liveTimeSyncTimer = null;
  let mountToken = 0;
  let listenersBound = false;

  const getSRemote = () => sdkMod?.sremote || (typeof window !== 'undefined' ? window.sremote : null) || null;

  function handleAccept(data) {
    statusText.value = `Connected: ${data?.instanceId || 'media'}`;
    statusConnected.value = true;
  }

  function handleTimeUpdate(data) {
    if (isSeeking.value) return;
    const state = data?.state || data;
    const cur = Number(state?.currentTime ?? 0);
    const dur = Number(state?.duration ?? 0);
    if (dur > 0) {
      duration.value = dur;
      currentTime.value = cur;
    }
  }

  function bindListeners() {
    if (listenersBound) return;
    const client = getSRemote();
    if (client) {
      client.on('accept', handleAccept);
      client.on('timeupdate', handleTimeUpdate);
      listenersBound = true;
    }
  }

  async function ensureLibs() {
    if (typeof window === 'undefined') return;
    if (!sdkMod) {
      try {
        sdkMod = await import('@sremote/sdk');
      } catch (err) {
        console.warn('[RecipesPlayground] Could not load @sremote/sdk:', err);
      }
    }
    if (!ready2useMod) {
      try {
        ready2useMod = await import('@sremote/ready2use');
      } catch (err) {
        console.warn('[RecipesPlayground] Could not load @sremote/ready2use:', err);
      }
    }
    bindListeners();
  }

  function cleanupRuntime() {
    if (liveTimeSyncTimer) {
      clearInterval(liveTimeSyncTimer);
      liveTimeSyncTimer = null;
    }
    if (activeSession) {
      try {
        activeSession.destroy?.();
      } catch (err) {
        console.warn('[RecipesPlayground] Error destroying session:', err);
      }
      activeSession = null;
    }
  }

  function startLiveProgressSync(session) {
    if (liveTimeSyncTimer) clearInterval(liveTimeSyncTimer);
    liveTimeSyncTimer = setInterval(() => {
      if (!activeSession || !session.adapter) return;
      try {
        const adapter = session.adapter;
        const cur = typeof adapter.getCurrentTime === 'function' ? adapter.getCurrentTime() : 0;
        const dur = typeof adapter.getDuration === 'function' ? adapter.getDuration() : 0;
        const paused = typeof adapter.paused === 'function' ? adapter.paused() : Boolean(adapter.paused);
        if (dur > 0 && typeof adapter.emit === 'function') {
          adapter.emit('timeupdate', { state: { paused, currentTime: cur, duration: dur } });
        }
      } catch {}
    }, 500);
  }

  async function mountPlatform(platformId) {
    if (typeof window === 'undefined') return;
    const token = ++mountToken;
    await ensureLibs();
    if (token !== mountToken) return;

    const container = playerMountRef.value;
    if (!container) return;

    cleanupRuntime();
    container.innerHTML = '';

    const sremoteClient = getSRemote();
    sremoteClient?.adapters?.unregister?.();

    statusText.value = dict.value.statusReady || 'Ready';
    statusConnected.value = false;
    currentTime.value = 0;
    duration.value = 100;

    if (ready2useMod?.[platformId]?.mount) {
      try {
        const presets = getProviderPresets(window.location.hostname || 'localhost');
        const options = { ...(presets[platformId] || {}), sremote: sremoteClient };
        const session = await ready2useMod[platformId].mount(container, options);
        if (token !== mountToken) {
          session?.destroy?.();
          return;
        }
        activeSession = session;

        if (session.adapter) {
          const origEmit = session.adapter.emit?.bind(session.adapter);
          session.adapter.emit = (event, payload) => {
            try {
              origEmit?.(event, payload);
            } catch {}
            sremoteClient?.emit?.(event, payload);
          };
        }

        startLiveProgressSync(session);

        const iframeEl =
          session.iframe ||
          (session.element?.tagName === 'IFRAME' ? session.element : session.element?.querySelector('iframe'));
        try {
          sremoteClient?.hello?.(iframeEl?.contentWindow ? { target: iframeEl.contentWindow } : undefined);
        } catch {
          sremoteClient?.hello?.();
        }

        if (session.instanceId) {
          statusText.value = `Connected: ${session.instanceId}`;
          statusConnected.value = true;
        }
        return;
      } catch (err) {
        console.warn(`[RecipesPlayground] Ready2Use mount failed for '${platformId}', falling back:`, err);
      }
    }

    const iframe = document.createElement('iframe');
    iframe.id = `raw-player-frame-${platformId}`;
    iframe.src = platformId === 'html5' ? withBase('/demo-frames/sample-player.html') : 'about:blank';
    iframe.allow = 'autoplay; fullscreen; picture-in-picture';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = 'none';

    iframe.addEventListener('load', () => {
      try {
        sremoteClient?.hello?.({ target: iframe.contentWindow });
      } catch {
        sremoteClient?.hello?.();
      }
    });

    container.appendChild(iframe);
    activeSession = {
      element: iframe,
      iframe,
      remote: sremoteClient,
      destroy: () => {
        try {
          container.innerHTML = '';
        } catch {}
      },
    };
  }

  function triggerAction(action, arg) {
    statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.${action}(${arg !== undefined ? JSON.stringify(arg) : ''})`;
    const sremoteClient = getSRemote();
    if (!sremoteClient) return;
    sremoteClient[action]?.(arg);
  }

  function onSeekInput(e) {
    isSeeking.value = true;
    currentTime.value = Number(e.target.value);
  }

  function onSeekChange(e) {
    isSeeking.value = false;
    const sec = Number(e.target.value);
    statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.seekTo(${sec.toFixed(1)})`;
    getSRemote()?.seekTo?.(sec);
  }

  function onVolumeInput(e) {
    volume.value = Number(e.target.value);
  }

  function onVolumeChange(e) {
    const vol = Number(e.target.value);
    volume.value = vol;
    statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.volume(${vol.toFixed(2)})`;
    getSRemote()?.volume?.(vol);
  }

  function onRateChange(e) {
    const rate = Number(e.target.value);
    playbackRate.value = rate;
    statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.speed(${rate})`;
    getSRemote()?.speed?.(rate);
  }

  function reloadCurrentPlayer() {
    statusText.value = `${dict.value.statusCommand || 'Command'}: reloadCurrentPlayer()`;
    mountPlatform(currentPlatformId.value);
  }

  watch(currentPlatformId, id => {
    mountPlatform(id);
  });

  onMounted(() => {
    statusText.value = dict.value.statusReady || 'Ready';
    mountPlatform(currentPlatformId.value);
  });

  onBeforeUnmount(() => {
    const client = getSRemote();
    if (listenersBound && client) {
      client.off('accept', handleAccept);
      client.off('timeupdate', handleTimeUpdate);
      listenersBound = false;
    }
    cleanupRuntime();
  });

  return {
    statusText,
    statusConnected,
    currentTime,
    duration,
    volume,
    playbackRate,
    triggerAction,
    reloadCurrentPlayer,
    onSeekInput,
    onSeekChange,
    onVolumeInput,
    onVolumeChange,
    onRateChange,
  };
}
