import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

const IFRAME_ALLOW = 'autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share';

const SANDBOX_I18N = {
  vi: {
    title: 'SDK-less Sandbox Demo (6 Slots)',
    subtitle: 'Kiểm thử điều khiển iframe không có JS SDK thông qua SRemote Userscript & MessagePort.',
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
    speed: 1,
    isSeeking: false,
    iframeEl: null,
  };
}

export function useSandboxRuntime({ isVi, totalSlots = 6, defaultUrl = '', hostReadyEvent = 'sremote:host:ready' }) {
  const t = computed(() => (isVi.value ? SANDBOX_I18N.vi : SANDBOX_I18N.en));
  const filterMode = ref('all');
  const mountEls = new Map();
  let sremoteClient = null;
  let listenerAbortController = null;

  const slots = reactive(Array.from({ length: totalSlots }, (_, index) => createSlotState(index, defaultUrl)));

  const visibleSlots = computed(() =>
    slots.filter(slot => {
      if (filterMode.value === 'active') return slot.connectionStatus === 'connected' || Boolean(slot.iframeEl);
      if (filterMode.value === '1-3') return slot.num <= 3;
      if (filterMode.value === '4-6') return slot.num >= 4;
      return true;
    }),
  );

  function setMountEl(slotId, el) {
    if (el) mountEls.set(slotId, el);
    else mountEls.delete(slotId);
  }

  function getSlotStatusLabel(slot) {
    if (slot.connectionStatus === 'connected') return `${t.value.connected} (${slot.slotId})`;
    return t.value[slot.connectionStatus] || t.value.idle;
  }

  function getSlotMediaLabel(slot) {
    return slot.mediaText || (slot.paused ? t.value.paused : t.value.playing);
  }

  function applyMediaState(slot, state) {
    if (!state || typeof state !== 'object') return;
    if (typeof state.paused === 'boolean') slot.paused = state.paused;
    if (!slot.isSeeking && Number.isFinite(Number(state.currentTime))) slot.currentTime = Number(state.currentTime);
    if (Number.isFinite(Number(state.duration)) && Number(state.duration) > 0) slot.duration = Number(state.duration);
    if (Number.isFinite(Number(state.volume))) slot.volume = Number(state.volume);
    if (typeof state.muted === 'boolean') slot.muted = state.muted;
    if (Number.isFinite(Number(state.playbackRate))) slot.speed = Number(state.playbackRate);
  }

  function loadSlot(slot) {
    const raw = slot.url.trim();
    const container = mountEls.get(slot.slotId);
    if (!raw || !container) return;

    removeSlot(slot, false);
    slot.loadedUrl = raw;
    slot.connectionStatus = 'loading';

    const iframe = document.createElement('iframe');
    iframe.id = slot.slotId;
    iframe.allow = IFRAME_ALLOW;
    iframe.allowFullscreen = true;
    iframe.src = raw;
    Object.assign(iframe.style, { width: '100%', height: '100%', border: 'none' });

    iframe.addEventListener('load', () => {
      if (slot.iframeEl !== iframe) return;
      try {
        sremoteClient?.hello?.({ target: iframe });
      } catch {
        sremoteClient?.hello?.();
      }
    });

    slot.iframeEl = iframe;
    container.appendChild(iframe);
  }

  function removeSlot(slot, clearUrl = false) {
    if (clearUrl) slot.url = '';
    if (slot.iframeEl && typeof sremoteClient === 'function') {
      try {
        sremoteClient(slot.iframeEl).lenient().destroy()?.catch?.(() => {});
      } catch {}
    }
    try {
      slot.iframeEl?.remove();
    } catch {}
    Object.assign(slot, { iframeEl: null, loadedUrl: '', connectionStatus: 'idle', controlsEnabled: false, paused: true, currentTime: 0, duration: 0, mediaText: '' });
  }

  function sendSlotCommand(slot, action, arg) {
    if (typeof sremoteClient !== 'function' || !slot.iframeEl) return;
    const target = sremoteClient(slot.iframeEl).lenient();
    const result = arg !== undefined ? target[action]?.(arg) : target[action]?.();
    result?.catch?.(err => console.warn(`[Sandbox ${slot.slotId}] ${action} failed:`, err));
  }

  function sendGlobalCommand(action, arg) {
    if (typeof sremoteClient?.all !== 'function') return;
    const group = sremoteClient.all().lenient();
    const result = arg !== undefined ? group[action]?.(arg) : group[action]?.();
    result?.catch?.(err => console.warn(`[Sandbox Global] ${action} failed:`, err));
  }

  function handleSdkEvent(payload = {}) {
    const eventTarget = payload?.target || payload?.element;
    if (!eventTarget) return;
    const slot = slots.find(s => s.iframeEl && (s.iframeEl === eventTarget || s.iframeEl.contentWindow === eventTarget));
    if (!slot) return;

    const eventName = String(payload?.event || payload?.type || '').toLowerCase();
    if (eventName === 'disconnect' || eventName === 'mediadisconnected') {
      slot.connectionStatus = 'disconnected';
      slot.controlsEnabled = false;
      return;
    }

    slot.connectionStatus = 'connected';
    slot.controlsEnabled = true;
    if (payload.state) applyMediaState(slot, payload.state);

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

  const onHostReady = () => {
    try {
      sremoteClient?.hello?.();
    } catch {}
  };

  onMounted(async () => {
    if (typeof window === 'undefined') return;
    listenerAbortController = new AbortController();
    const { signal } = listenerAbortController;
    try {
      const mod = await import('@sremote/sdk');
      sremoteClient = mod.sremote || window.sremote;
      if (sremoteClient) {
        sremoteClient.on('*', handleSdkEvent, { signal });
        sremoteClient.hello?.();
      }
    } catch (err) {
      console.warn('[SdklessSandbox] Failed to load @sremote/sdk:', err);
    }

    window.addEventListener(hostReadyEvent, onHostReady, { signal });
    if (slots[0]?.url) loadSlot(slots[0]);
  });

  onBeforeUnmount(() => {
    listenerAbortController?.abort();
    listenerAbortController = null;
    slots.forEach(slot => removeSlot(slot, false));
  });

  return { t, filterMode, visibleSlots, setMountEl, getSlotStatusLabel, getSlotMediaLabel, loadSlot, removeSlot, sendSlotCommand, sendGlobalCommand };
}
