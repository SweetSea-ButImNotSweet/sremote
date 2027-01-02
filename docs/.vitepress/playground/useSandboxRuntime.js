import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { applyMediaState, executeFluentAction, formatActionError, loadSRemoteModules, matchesTarget } from './sremoteSession.js';

const IFRAME_ALLOW = 'autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share';

const SANDBOX_I18N = {
  vi: {
    title: 'SDK-less Sandbox Demo (6 Slots)',
    subtitle: 'Kiểm thử điều khiển iframe không có JS SDK thông qua SRemote Userscript & MessagePort.',
    userscriptReady: 'Userscript: Đã sẵn sàng',
    userscriptMissing: 'Chưa cài Userscript',
    installUserscript: 'Cài Userscript',
    playAll: 'Phát tất cả',
    pauseAll: 'Dừng tất cả',
    muteAll: 'Tắt tiếng tất cả',
    unmuteAll: 'Bật tiếng tất cả',
    filterLabel: 'Hiển thị:',
    viewAll: 'Tất cả 6 Slots',
    viewActive: 'Chỉ Slot đang chạy',
    view13: 'Slot 1–3',
    view46: 'Slot 4–6',
    urlPlaceholder: 'Nhập URL video hoặc trang nhúng...',
    load: 'Nạp',
    clear: 'Xoá',
    remove: 'Gỡ',
    play: '▶ Phát',
    pause: '⏸ Dừng',
    mute: '🔇 Mute',
    unmute: '🔊 Unmute',
    seekBack: '⏪ -10s',
    seekFwd: '+10s ⏩',
    fullscreen: '⛶ Full',
    seekLabel: 'Tua:',
    volLabel: 'Âm lượng:',
    speed: 'Tốc độ:',
    connLabel: 'Kết nối:',
    mediaLabel: 'Media:',
    placeholder: 'Chưa nạp video. Nhập URL và nhấn "Nạp" để bắt đầu.',
    idle: 'Chưa nạp',
    loading: 'Đang nạp...',
    connected: 'Đã kết nối',
    disconnected: 'Ngắt kết nối',
    playing: 'Đang phát',
    paused: 'Tạm dừng',
    ended: 'Đã phát xong',
    buffering: 'Đang đệm...',
    error: 'Lỗi media',
  },
  en: {
    title: 'SDK-less Sandbox Demo (6 Slots)',
    subtitle: 'Test controlling SDK-less cross-origin iframes via SRemote Userscript & MessagePort.',
    userscriptReady: 'Userscript: Ready',
    userscriptMissing: 'Userscript Missing',
    installUserscript: 'Install Userscript',
    playAll: 'Play All',
    pauseAll: 'Pause All',
    muteAll: 'Mute All',
    unmuteAll: 'Unmute All',
    filterLabel: 'Display:',
    viewAll: 'All 6 Slots',
    viewActive: 'Active Only',
    view13: 'Slots 1–3',
    view46: 'Slots 4–6',
    urlPlaceholder: 'Enter embed or video URL...',
    load: 'Load',
    clear: 'Clear',
    remove: 'Remove',
    play: '▶ Play',
    pause: '⏸ Pause',
    mute: '🔇 Mute',
    unmute: '🔊 Unmute',
    seekBack: '⏪ -10s',
    seekFwd: '+10s ⏩',
    fullscreen: '⛶ Full',
    seekLabel: 'Seek:',
    volLabel: 'Volume:',
    speed: 'Speed:',
    connLabel: 'Connection:',
    mediaLabel: 'Media:',
    placeholder: 'No video loaded. Enter a URL and click "Load" to start.',
    idle: 'Idle',
    loading: 'Loading...',
    connected: 'Connected',
    disconnected: 'Disconnected',
    playing: 'Playing',
    paused: 'Paused',
    ended: 'Ended',
    buffering: 'Buffering...',
    error: 'Media error',
  },
};

function createSlotState(index, defaultUrl) {
  const num = index + 1;
  return {
    num,
    slotId: `slot_${num}`,
    url: num === 1 ? defaultUrl : '',
    loadedUrl: '',
    connectionStatus: 'idle',
    mediaText: '',
    controlsEnabled: false,
    paused: true,
    currentTime: 0,
    duration: 0,
    volume: 1,
    muted: false,
    playbackRate: 1,
    isSeeking: false,
    iframeElement: null,
  };
}

export function useSandboxRuntime({ isVi, totalSlots = 6, defaultUrl = '', hostReadyEvent = 'sremote:host:ready' }) {
  const t = computed(() => (isVi.value ? SANDBOX_I18N.vi : SANDBOX_I18N.en));
  const filterMode = ref('all');
  const userscriptAvailable = ref(false);
  const mountContainers = new Map();
  let sremoteClient = null;
  let listenerAbortController = null;

  const slots = reactive(Array.from({ length: totalSlots }, (_, index) => createSlotState(index, defaultUrl)));

  const visibleSlots = computed(() =>
    slots.filter(slot => {
      if (filterMode.value === 'active') return slot.connectionStatus === 'connected' || Boolean(slot.iframeElement);
      if (filterMode.value === '1-3') return slot.num <= 3;
      if (filterMode.value === '4-6') return slot.num >= 4;
      return true;
    }),
  );

  function setMountEl(slotId, element) {
    if (element) mountContainers.set(slotId, element);
    else mountContainers.delete(slotId);
  }

  function getSlotStatusLabel(slot) {
    if (slot.connectionStatus === 'connected') return `${t.value.connected} (${slot.slotId})`;
    return t.value[slot.connectionStatus] || t.value.idle;
  }

  function getSlotMediaLabel(slot) {
    return slot.mediaText || (slot.paused ? t.value.paused : t.value.playing);
  }

  function syncUserscriptAvailability() {
    userscriptAvailable.value = Boolean(sremoteClient?.isUserscriptAvailable?.());
  }

  function openInstallModal() {
    sremoteClient?.showInstallModal?.({
      onSuccess: () => {
        syncUserscriptAvailability();
        sremoteClient?.hello?.();
      },
    });
  }

  function loadSlot(slot) {
    const rawUrl = slot.url.trim();
    const container = mountContainers.get(slot.slotId);
    if (!rawUrl || !container) return;

    removeSlot(slot, false);
    slot.loadedUrl = rawUrl;
    slot.connectionStatus = 'loading';
    slot.mediaText = '';

    const iframe = document.createElement('iframe');
    iframe.id = slot.slotId;
    iframe.allow = IFRAME_ALLOW;
    iframe.allowFullscreen = true;
    iframe.src = rawUrl;
    Object.assign(iframe.style, { width: '100%', height: '100%', border: 'none' });

    if (typeof sremoteClient === 'function') {
      try {
        sremoteClient(iframe).tag(slot.slotId);
      } catch {}
    }

    iframe.addEventListener('load', () => {
      if (slot.iframeElement !== iframe) return;
      sremoteClient?.hello?.({ target: iframe })?.catch?.(() => {});
    });

    slot.iframeElement = iframe;
    container.appendChild(iframe);
  }

  function removeSlot(slot, clearUrl = false) {
    if (clearUrl) slot.url = '';
    if (slot.iframeElement && typeof sremoteClient === 'function') {
      sremoteClient(slot.iframeElement)
        .lenient()
        .destroy()
        ?.catch?.(() => {});
    }
    try {
      slot.iframeElement?.remove();
    } catch {}
    Object.assign(slot, {
      iframeElement: null,
      loadedUrl: '',
      connectionStatus: 'idle',
      controlsEnabled: false,
      paused: true,
      currentTime: 0,
      duration: 0,
      playbackRate: 1,
      mediaText: '',
    });
  }

  async function sendSlotCommand(slot, action, value) {
    if (typeof sremoteClient !== 'function' || !slot.iframeElement) return;
    const result = await executeFluentAction(sremoteClient(slot.iframeElement), action, value);
    if (!result.ok) {
      slot.mediaText = formatActionError(result.error);
    }
  }

  async function sendGlobalCommand(action, value) {
    if (typeof sremoteClient?.all !== 'function') return;
    const result = await executeFluentAction(sremoteClient.all(), action, value);
    if (!result.ok) {
      console.warn(`[Sandbox Global] ${action}:`, formatActionError(result.error));
    }
  }

  function handleSdkEvent(payload = {}) {
    const slot = slots.find(item => matchesTarget(payload, item.iframeElement));
    if (!slot) return;

    const eventName = String(payload?.event || payload?.type || '').toLowerCase();
    if (eventName === 'disconnect' || eventName === 'mediadisconnected') {
      slot.connectionStatus = 'disconnected';
      slot.controlsEnabled = false;
      return;
    }

    slot.connectionStatus = 'connected';
    slot.controlsEnabled = true;
    syncUserscriptAvailability();
    if (payload.state) applyMediaState(slot, payload.state, { isSeeking: slot.isSeeking });

    const mediaLabels = {
      play: [false, t.value.playing],
      pause: [true, t.value.paused],
      ended: [true, t.value.ended],
      waiting: [slot.paused, t.value.buffering],
      buffering: [slot.paused, t.value.buffering],
      'buffer:progress': [slot.paused, t.value.buffering],
      error: [slot.paused, t.value.error],
    };
    const mapped = mediaLabels[eventName];
    if (mapped) {
      [slot.paused, slot.mediaText] = mapped;
    }
  }

  onMounted(async () => {
    if (typeof window === 'undefined') return;
    listenerAbortController = new AbortController();
    const { signal } = listenerAbortController;

    const { sremote } = await loadSRemoteModules();
    sremoteClient = sremote;
    syncUserscriptAvailability();

    if (sremoteClient) {
      sremoteClient.on('*', handleSdkEvent, { signal });
      sremoteClient.hello?.()?.catch?.(() => {});
    }

    window.addEventListener(
      hostReadyEvent,
      () => {
        syncUserscriptAvailability();
        sremoteClient?.hello?.()?.catch?.(() => {});
      },
      { signal },
    );

    if (slots[0]?.url) loadSlot(slots[0]);
  });

  onBeforeUnmount(() => {
    listenerAbortController?.abort();
    listenerAbortController = null;
    slots.forEach(slot => removeSlot(slot, false));
  });

  return {
    t,
    filterMode,
    userscriptAvailable,
    visibleSlots,
    setMountEl,
    getSlotStatusLabel,
    getSlotMediaLabel,
    openInstallModal,
    loadSlot,
    removeSlot,
    sendSlotCommand,
    sendGlobalCommand,
  };
}
