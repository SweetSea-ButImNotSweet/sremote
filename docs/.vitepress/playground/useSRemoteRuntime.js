import { onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { withBase } from 'vitepress';
import { getProviderPresets } from './recipesData.js';
import { applyMediaState, executeFluentAction, formatActionError, loadSRemoteModules, matchesTarget } from './sremoteSession.js';

function createInitialMediaState() {
  return {
    paused: true,
    currentTime: 0,
    duration: 100,
    volume: 1,
    muted: false,
    playbackRate: 1,
    isLive: false,
    fullscreen: false,
  };
}

/**
 * Client-only SRemote player runtime composable for the Playground (v6-native).
 */
export function useSRemoteRuntime(currentPlatformId, playerMountRef, dict) {
  const statusText = ref('');
  const statusConnected = ref(false);
  const mediaState = reactive(createInitialMediaState());

  let sremoteClient = null;
  let ready2useModule = null;
  let activeSession = null;
  let isSeeking = false;
  let mountToken = 0;
  let sdkAbortController = null;
  let sessionAbortController = null;

  function resetMediaState() {
    Object.assign(mediaState, createInitialMediaState());
    isSeeking = false;
  }

  function syncStateFromEvent(payload) {
    if (!activeSession || !matchesTarget(payload, activeSession.element, activeSession.adapter)) return;
    applyMediaState(mediaState, payload?.state || payload, { isSeeking });
  }

  function handleSdkEvent(payload) {
    if (!activeSession || !matchesTarget(payload, activeSession.element, activeSession.adapter)) return;
    const eventName = String(payload?.event || payload?.type || '').toLowerCase();
    if (eventName === 'accept') {
      statusText.value = `Connected: ${activeSession.platformId || 'media'}`;
      statusConnected.value = true;
      return;
    }
    if (eventName === 'disconnect' || eventName === 'mediadisconnected') {
      statusText.value = `Disconnected: ${activeSession.platformId || 'media'}`;
      statusConnected.value = false;
      return;
    }
    syncStateFromEvent(payload);
  }

  function cleanupRuntime() {
    sessionAbortController?.abort();
    sessionAbortController = null;
    if (!activeSession) return;
    try {
      activeSession.destroy?.();
    } catch (error) {
      console.warn('[RecipesPlayground] Error destroying session:', error);
    }
    activeSession = null;
  }

  function mountHtml5Sample(container, platformId) {
    const iframe = document.createElement('iframe');
    iframe.id = `raw-player-frame-${platformId}`;
    iframe.src = withBase('/demo-frames/sample-player.html');
    iframe.allow = 'autoplay; fullscreen; picture-in-picture';
    Object.assign(iframe.style, { width: '100%', height: '100%', border: 'none' });

    iframe.addEventListener('load', () => {
      sremoteClient?.hello?.({ target: iframe })?.catch?.(() => {});
    });

    container.appendChild(iframe);
    activeSession = {
      platformId,
      element: iframe,
      adapter: null,
      remote: null,
      destroy: () => {
        sremoteClient?.(iframe)?.lenient()?.destroy?.()?.catch?.(() => {});
        iframe.remove();
      },
    };
  }

  async function mountReady2UseProvider(container, platformId, token) {
    const provider = ready2useModule?.[platformId];
    if (!provider || typeof ready2useModule?.mount !== 'function') {
      statusText.value = `Unavailable provider: ${platformId}`;
      return;
    }

    const presets = getProviderPresets(window.location.hostname || 'localhost');
    const options = { ...(presets[platformId] || {}), sremote: sremoteClient };

    try {
      const session = await ready2useModule.mount(container, provider, options);
      if (token !== mountToken) {
        session?.destroy?.();
        return;
      }

      const element = session.iframe || session.element;
      activeSession = { ...session, element, platformId };

      if (session.adapter) {
        sessionAbortController = new AbortController();
        if (typeof session.remote?.on === 'function') {
          session.remote.on('*', syncStateFromEvent, { signal: sessionAbortController.signal });
        }
        statusText.value = `Connected: ${platformId}`;
        statusConnected.value = true;
        return;
      }

      activeSession.remote = null;
      sremoteClient?.hello?.(element ? { target: element } : undefined)?.catch?.(() => {});
    } catch (error) {
      statusText.value = formatActionError({ code: 'MOUNT_FAILED', message: error?.message || String(error) });
      statusConnected.value = false;
    }
  }

  async function mountPlatform(platformId) {
    if (typeof window === 'undefined') return;
    const token = ++mountToken;

    if (!sremoteClient && !ready2useModule) {
      const modules = await loadSRemoteModules();
      sremoteClient = modules.sremote;
      ready2useModule = modules.ready2use;
      if (sremoteClient && !sdkAbortController) {
        sdkAbortController = new AbortController();
        sremoteClient.on('*', handleSdkEvent, { signal: sdkAbortController.signal });
      }
    }
    if (token !== mountToken) return;

    const container = playerMountRef.value;
    if (!container) return;

    cleanupRuntime();
    resetMediaState();
    container.innerHTML = '';

    statusText.value = dict.value.statusReady || 'Ready';
    statusConnected.value = false;

    if (platformId === 'html5') {
      mountHtml5Sample(container, platformId);
      return;
    }
    await mountReady2UseProvider(container, platformId, token);
  }

  function resolveController() {
    if (activeSession?.remote) return activeSession.remote;
    const target = activeSession?.element || activeSession?.adapter;
    if (typeof sremoteClient === 'function' && target) return sremoteClient(target);
    return null;
  }

  async function runCommand(action, value, label) {
    const controller = resolveController();
    const result = await executeFluentAction(controller, action, value);
    if (!result.ok) {
      statusText.value = formatActionError(result.error);
      return;
    }
    if (label) statusText.value = label;
  }

  function triggerAction(action, value) {
    const prefix = activeSession?.remote ? 'remote' : 'sremote()';
    const argText = value !== undefined ? JSON.stringify(value) : '';
    const label = `${dict.value.statusCommand || 'Command'}: ${prefix}.${action}(${argText})`;
    runCommand(action, value, label);
  }

  function onSeekInput(event) {
    isSeeking = true;
    mediaState.currentTime = Number(event.target.value);
  }

  function onSeekChange(event) {
    isSeeking = false;
    const seconds = Number(event.target.value);
    const label = `${dict.value.statusCommand || 'Command'}: seekTo(${seconds.toFixed(1)})`;
    runCommand('seekTo', seconds, label);
  }

  function onVolumeInput(event) {
    mediaState.volume = Number(event.target.value);
  }

  function onVolumeChange(event) {
    const nextVolume = Number(event.target.value);
    mediaState.volume = nextVolume;
    const label = `${dict.value.statusCommand || 'Command'}: volume(${nextVolume.toFixed(2)})`;
    runCommand('volume', nextVolume, label);
  }

  function onRateChange(event) {
    const rate = Number(event.target.value);
    mediaState.playbackRate = rate;
    const label = `${dict.value.statusCommand || 'Command'}: speed(${rate})`;
    runCommand('speed', rate, label);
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
    sdkAbortController?.abort();
    sdkAbortController = null;
    cleanupRuntime();
  });

  return {
    statusText,
    statusConnected,
    mediaState,
    triggerAction,
    reloadCurrentPlayer,
    onSeekInput,
    onSeekChange,
    onVolumeInput,
    onVolumeChange,
    onRateChange,
  };
}
