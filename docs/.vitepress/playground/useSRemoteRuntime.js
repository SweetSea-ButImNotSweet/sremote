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
  let unbindRemoteTime = null;
  let mountToken = 0;
  let listenerAbortController = null;

  const getSRemote = () => sdkMod?.sremote || (typeof window !== 'undefined' ? window.sremote : null) || null;

  function matchesActiveSession(data) {
    if (!activeSession) return false;
    const eventTarget = data?.target || data?.element;
    if (!eventTarget) return false;
    const sessionEl = activeSession.element || activeSession.iframe;
    return eventTarget === sessionEl || (sessionEl?.contentWindow && eventTarget === sessionEl.contentWindow) || eventTarget === activeSession.adapter;
  }

  function handleAccept(data) {
    if (!matchesActiveSession(data)) return;
    statusText.value = `Connected: ${activeSession.platformId || 'media'}`;
    statusConnected.value = true;
  }

  function syncStateFromEvent(data) {
    if (!matchesActiveSession(data)) return;
    const state = data?.state || data;
    if (!state || typeof state !== 'object') return;
    if (!isSeeking.value) {
      const cur = Number(state.currentTime ?? 0);
      const dur = Number(state.duration ?? 0);
      if (dur > 0) {
        duration.value = dur;
        currentTime.value = cur;
      }
    }
    if (Number.isFinite(Number(state.volume))) volume.value = Number(state.volume);
    if (Number.isFinite(Number(state.playbackRate))) playbackRate.value = Number(state.playbackRate);
  }

  function handleSdkEvent(data) {
    const eventName = String(data?.event || data?.type || '').toLowerCase();
    if (eventName === 'accept') {
      handleAccept(data);
      return;
    }
    syncStateFromEvent(data);
  }

  function bindListeners() {
    if (listenerAbortController) return;
    const client = getSRemote();
    if (client) {
      listenerAbortController = new AbortController();
      client.on('*', handleSdkEvent, { signal: listenerAbortController.signal });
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
    if (typeof unbindRemoteTime === 'function') {
      try {
        unbindRemoteTime();
      } catch {}
      unbindRemoteTime = null;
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
    statusText.value = dict.value.statusReady || 'Ready';
    statusConnected.value = false;
    currentTime.value = 0;
    duration.value = 100;

    const provider = ready2useMod?.[platformId];
    if (provider && typeof ready2useMod?.mount === 'function') {
      try {
        const presets = getProviderPresets(window.location.hostname || 'localhost');
        const options = { ...(presets[platformId] || {}), sremote: sremoteClient };
        const session = await ready2useMod.mount(container, provider, options);
        if (token !== mountToken) {
          session?.destroy?.();
          return;
        }
        activeSession = { ...session, platformId };

        if (session.adapter) {
          if (typeof session.remote?.on === 'function') {
            unbindRemoteTime = session.remote.on('timeupdate', syncStateFromEvent);
          }
          statusText.value = `Connected: ${platformId}`;
          statusConnected.value = true;
        } else {
          // SDK-less provider (e.g. bilibili): handshake with Userscript via @sremote/sdk
          activeSession.remote = null;
          const targetWin = (session.iframe || session.element)?.contentWindow;
          try {
            sremoteClient?.hello?.(targetWin ? { target: targetWin } : undefined);
          } catch {
            sremoteClient?.hello?.();
          }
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
        sremoteClient?.hello?.({ target: iframe });
      } catch {
        sremoteClient?.hello?.();
      }
    });

    container.appendChild(iframe);
    activeSession = {
      platformId,
      element: iframe,
      iframe,
      remote: null,
      destroy: () => {
        try {
          container.innerHTML = '';
        } catch {}
      },
    };
  }

  function dispatchCommand(action, arg) {
    const sremoteClient = getSRemote();
    const target = activeSession?.iframe || activeSession?.element || activeSession?.adapter;
    const controller = activeSession?.remote || (typeof sremoteClient === 'function' && target ? sremoteClient(target) : null);
    if (!controller || typeof controller[action] !== 'function') return;

    const chain = typeof controller.lenient === 'function' ? controller.lenient() : controller;
    const promise = arg !== undefined ? chain[action](arg) : chain[action]();
    promise?.catch?.(err => {
      console.warn(`[RecipesPlayground] Command '${action}' failed:`, err);
    });
  }

  function triggerAction(action, arg) {
    const label = activeSession?.remote ? `remote.${action}` : `sremote().${action}`;
    statusText.value = `${dict.value.statusCommand || 'Command'}: ${label}(${arg !== undefined ? JSON.stringify(arg) : ''})`;
    dispatchCommand(action, arg);
  }

  function onSeekInput(e) {
    isSeeking.value = true;
    currentTime.value = Number(e.target.value);
  }

  function onSeekChange(e) {
    isSeeking.value = false;
    const sec = Number(e.target.value);
    statusText.value = `${dict.value.statusCommand || 'Command'}: seekTo(${sec.toFixed(1)})`;
    dispatchCommand('seekTo', sec);
  }

  function onVolumeInput(e) {
    volume.value = Number(e.target.value);
  }

  function onVolumeChange(e) {
    const vol = Number(e.target.value);
    volume.value = vol;
    statusText.value = `${dict.value.statusCommand || 'Command'}: volume(${vol.toFixed(2)})`;
    dispatchCommand('volume', vol);
  }

  function onRateChange(e) {
    const rate = Number(e.target.value);
    playbackRate.value = rate;
    statusText.value = `${dict.value.statusCommand || 'Command'}: speed(${rate})`;
    dispatchCommand('speed', rate);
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
    listenerAbortController?.abort();
    listenerAbortController = null;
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
