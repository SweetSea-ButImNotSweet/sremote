<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useData, withBase } from 'vitepress';
import { formatTime } from '../playground/recipesData.js';

const { lang } = useData();
const isVi = computed(() => String(lang.value || '').toLowerCase().startsWith('vi'));

const t = computed(() =>
  isVi.value
    ? {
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
        pip: '📺 PiP',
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
      }
    : {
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
        pip: '📺 PiP',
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
);

const TOTAL_SLOTS = 6;
const IFRAME_ALLOW = 'autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share';

const filterMode = ref('all');
const mountEls = new Map();
let sremoteClient = null;
let unbindAll = null;

function createSlotState(index) {
  const num = index + 1;
  return {
    num,
    instanceId: `slot_${num}`,
    url: num === 1 ? withBase('/demo-frames/sample-player.html') : '',
    loadedUrl: '',
    connectionStatus: 'idle',
    connectionText: '',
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

const slots = reactive(Array.from({ length: TOTAL_SLOTS }, (_, i) => createSlotState(i)));

const visibleSlots = computed(() =>
  slots.filter(slot => {
    if (filterMode.value === 'active') return slot.connectionStatus === 'connected' || Boolean(slot.iframeEl);
    if (filterMode.value === '1-3') return slot.num <= 3;
    if (filterMode.value === '4-6') return slot.num >= 4;
    return true;
  }),
);

function setMountEl(instanceId, el) {
  if (el) mountEls.set(instanceId, el);
  else mountEls.delete(instanceId);
}

function getSlotStatusLabel(slot) {
  if (slot.connectionStatus === 'connected') return `${t.value.connected} (${slot.instanceId})`;
  if (slot.connectionStatus === 'loading') return t.value.loading;
  if (slot.connectionStatus === 'disconnected') return t.value.disconnected;
  return t.value.idle;
}

function getSlotMediaLabel(slot) {
  if (slot.mediaText) return slot.mediaText;
  return slot.paused ? t.value.paused : t.value.playing;
}

function loadSlot(slot) {
  const raw = slot.url.trim();
  if (!raw) return;
  const container = mountEls.get(slot.instanceId);
  if (!container) return;

  removeSlot(slot, false);
  slot.loadedUrl = raw;
  slot.connectionStatus = 'loading';

  const iframe = document.createElement('iframe');
  iframe.name = slot.instanceId;
  iframe.setAttribute('data-sremote-id', slot.instanceId);
  iframe.allow = IFRAME_ALLOW;
  iframe.allowFullscreen = true;
  iframe.src = raw;
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = 'none';

  iframe.addEventListener('load', () => {
    if (slot.iframeEl !== iframe) return;
    try {
      sremoteClient?.hello?.(iframe);
    } catch {
      sremoteClient?.hello?.();
    }
  });

  slot.iframeEl = iframe;
  container.appendChild(iframe);
}

function removeSlot(slot, clearUrl = false) {
  if (clearUrl) slot.url = '';
  try {
    slot.iframeEl?.remove();
  } catch {}
  slot.iframeEl = null;
  slot.loadedUrl = '';
  slot.connectionStatus = 'idle';
  slot.controlsEnabled = false;
  slot.paused = true;
  slot.currentTime = 0;
  slot.duration = 0;
  slot.mediaText = '';
}

function sendSlotCommand(slot, action, arg) {
  if (typeof sremoteClient !== 'function') return;
  const target = sremoteClient(slot.instanceId).lenient();
  const res = arg !== undefined ? target[action]?.(arg) : target[action]?.();
  res?.catch?.(err => console.warn(`[Sandbox ${slot.instanceId}] ${action} failed:`, err));
}

function sendGlobalCommand(action, arg) {
  if (typeof sremoteClient?.all !== 'function') return;
  const group = sremoteClient.all().lenient();
  const res = arg !== undefined ? group[action]?.(arg) : group[action]?.();
  res?.catch?.(err => console.warn(`[Sandbox Global] ${action} failed:`, err));
}

function handleSdkEvent(payload = {}) {
  const eventName = payload?.event || payload?.type;
  const targetId = payload?.instanceId || payload?.id;
  if (!targetId) return;
  const slot = slots.find(s => s.instanceId === targetId);
  if (!slot) return;

  const ev = String(eventName || '').toLowerCase();
  if (ev === 'accept') {
    slot.connectionStatus = 'connected';
    slot.controlsEnabled = true;
    if (payload.state) applyMediaState(slot, payload.state);
    return;
  }
  if (ev === 'disconnect' || ev === 'mediadisconnected') {
    slot.connectionStatus = 'disconnected';
    slot.controlsEnabled = false;
    return;
  }

  slot.controlsEnabled = true;
  slot.connectionStatus = 'connected';
  if (payload.state) applyMediaState(slot, payload.state);

  if (ev === 'play') {
    slot.paused = false;
    slot.mediaText = t.value.playing;
  } else if (ev === 'pause') {
    slot.paused = true;
    slot.mediaText = t.value.paused;
  } else if (ev === 'ended') {
    slot.paused = true;
    slot.mediaText = t.value.ended;
  } else if (ev === 'waiting' || ev === 'buffering' || ev === 'buffer:progress') {
    slot.mediaText = t.value.buffering;
  } else if (ev === 'error') {
    slot.mediaText = t.value.error;
  }
}

function applyMediaState(slot, state) {
  if (!state || typeof state !== 'object') return;
  if (typeof state.paused === 'boolean') slot.paused = state.paused;
  if (!slot.isSeeking && Number.isFinite(Number(state.currentTime))) {
    slot.currentTime = Number(state.currentTime);
  }
  if (Number.isFinite(Number(state.duration)) && Number(state.duration) > 0) {
    slot.duration = Number(state.duration);
  }
  if (Number.isFinite(Number(state.volume))) slot.volume = Number(state.volume);
  if (typeof state.muted === 'boolean') slot.muted = state.muted;
  if (Number.isFinite(Number(state.playbackRate))) slot.speed = Number(state.playbackRate);
}

const onDriverReady = () => {
  try {
    sremoteClient?.hello?.();
  } catch {}
};

onMounted(async () => {
  if (typeof window === 'undefined') return;
  try {
    const mod = await import('@sremote/sdk');
    sremoteClient = mod.sremote || window.sremote;
    if (sremoteClient) {
      unbindAll = sremoteClient.on('*', handleSdkEvent);
      sremoteClient.hello?.();
    }
  } catch (err) {
    console.warn('[SdklessSandbox] Failed to load @sremote/sdk:', err);
  }

  window.addEventListener('sremote:driver:ready', onDriverReady);
  if (slots[0]?.url) loadSlot(slots[0]);
});

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('sremote:driver:ready', onDriverReady);
  }
  try {
    unbindAll?.();
  } catch {}
  slots.forEach(s => removeSlot(s, false));
});
</script>

<template>
  <div class="sb-shell">
    <div class="sb-header">
      <div>
        <h1 class="sb-title">{{ t.title }}</h1>
        <p class="sb-subtitle">{{ t.subtitle }}</p>
      </div>
      <div class="sb-toolbar">
        <div class="sb-actions">
          <button type="button" class="sb-btn sb-btn-primary" @click="sendGlobalCommand('play')">{{ t.playAll }}</button>
          <button type="button" class="sb-btn" @click="sendGlobalCommand('pause')">{{ t.pauseAll }}</button>
          <button type="button" class="sb-btn" @click="sendGlobalCommand('mute', true)">{{ t.muteAll }}</button>
          <button type="button" class="sb-btn" @click="sendGlobalCommand('mute', false)">{{ t.unmuteAll }}</button>
        </div>
        <label class="sb-filter">
          <span>{{ t.filterLabel }}</span>
          <select v-model="filterMode" class="sb-select">
            <option value="all">{{ t.viewAll }}</option>
            <option value="active">{{ t.viewActive }}</option>
            <option value="1-3">{{ t.view13 }}</option>
            <option value="4-6">{{ t.view46 }}</option>
          </select>
        </label>
      </div>
    </div>

    <div class="sb-grid">
      <section v-for="slot in visibleSlots" :key="slot.instanceId" class="sb-card">
        <header class="sb-card-head">
          <span class="sb-slot-id">Slot {{ slot.num }} · <code>{{ slot.instanceId }}</code></span>
          <span class="sb-badge" :data-status="slot.connectionStatus">{{ getSlotStatusLabel(slot) }}</span>
        </header>

        <form class="sb-url-row" @submit.prevent="loadSlot(slot)">
          <input v-model="slot.url" type="url" class="sb-input" :placeholder="t.urlPlaceholder" />
          <button type="submit" class="sb-btn sb-btn-primary">{{ t.load }}</button>
          <button type="button" class="sb-btn" @click="removeSlot(slot, true)">{{ t.clear }}</button>
        </form>

        <div :ref="el => setMountEl(slot.instanceId, el)" class="sb-frame-box">
          <div v-if="!slot.iframeEl" class="sb-placeholder">{{ t.placeholder }}</div>
        </div>

        <div class="sb-controls">
          <div class="sb-ctrl-grid">
            <button type="button" class="sb-btn sb-btn-primary" @click="sendSlotCommand(slot, 'toggle')">
              {{ slot.paused ? t.play : t.pause }}
            </button>
            <button type="button" class="sb-btn" @click="sendSlotCommand(slot, 'seek', -10)">{{ t.seekBack }}</button>
            <button type="button" class="sb-btn" @click="sendSlotCommand(slot, 'seek', 10)">{{ t.seekFwd }}</button>
            <button type="button" class="sb-btn" @click="sendSlotCommand(slot, 'mute', !slot.muted)">
              {{ slot.muted ? t.unmute : t.mute }}
            </button>
            <button type="button" class="sb-btn" @click="sendSlotCommand(slot, 'pip')">{{ t.pip }}</button>
            <button type="button" class="sb-btn" @click="sendSlotCommand(slot, 'fullscreen')">{{ t.fullscreen }}</button>
          </div>

          <div class="sb-seek-row">
            <span class="sb-label">{{ t.seekLabel }}</span>
            <input
              type="range"
              class="sb-range"
              min="0"
              :max="slot.duration || 100"
              step="0.5"
              :value="slot.currentTime"
              @input="e => { slot.isSeeking = true; slot.currentTime = Number(e.target.value); }"
              @change="e => { slot.isSeeking = false; sendSlotCommand(slot, 'seekTo', Number(e.target.value)); }"
            />
            <span class="sb-time">{{ formatTime(slot.currentTime) }} / {{ slot.duration > 0 ? formatTime(slot.duration) : '--:--' }}</span>
          </div>

          <div class="sb-sliders-row">
            <span class="sb-label">{{ t.volLabel }}</span>
            <input
              type="range"
              class="sb-range sb-vol"
              min="0"
              max="1"
              step="0.05"
              :value="slot.volume"
              @input="e => { slot.volume = Number(e.target.value); sendSlotCommand(slot, 'volume', slot.volume); }"
            />
            <span class="sb-vol-val">{{ Math.round((slot.muted ? 0 : slot.volume) * 100) }}%</span>
            <span class="sb-label">{{ t.speed }}</span>
            <select
              class="sb-select"
              :value="slot.speed"
              :aria-label="t.speed"
              @change="e => { slot.speed = Number(e.target.value); sendSlotCommand(slot, 'speed', slot.speed); }"
            >
              <option :value="0.5">0.5x</option>
              <option :value="1">1x</option>
              <option :value="1.25">1.25x</option>
              <option :value="1.5">1.5x</option>
              <option :value="2">2x</option>
            </select>
          </div>

          <div class="sb-status-panel" aria-live="polite">
            <div class="sb-status-row">
              <span class="sb-status-label">{{ t.connLabel }}</span>
              <span class="sb-status-text">{{ getSlotStatusLabel(slot) }}</span>
            </div>
            <div class="sb-status-row">
              <span class="sb-status-label">{{ t.mediaLabel }}</span>
              <span class="sb-status-text">{{ getSlotMediaLabel(slot) }}</span>
              <button v-if="slot.iframeEl" type="button" class="sb-link-btn" @click="removeSlot(slot, false)">{{ t.remove }}</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.sb-shell {
  max-width: 1360px;
  margin: 0 auto;
  padding: 24px 20px 48px;
}

.sb-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 20px;
}

.sb-title {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
}

.sb-subtitle {
  margin: 4px 0 0;
  color: var(--vp-c-text-2);
  font-size: 14px;
}

.sb-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.sb-actions,
.sb-filter,
.sb-url-row,
.sb-ctrl-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.sb-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 1100px) {
  .sb-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .sb-grid {
    grid-template-columns: 1fr;
  }
}

.sb-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-soft);
}

.sb-card-head,
.sb-foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
}

.sb-slot-id {
  font-weight: 600;
}

.sb-badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  background: var(--vp-c-default-soft);
  color: var(--vp-c-text-2);
}

.sb-badge[data-status='connected'] {
  background: rgba(16, 185, 129, 0.16);
  color: var(--vp-c-brand-1);
}

.sb-badge[data-status='loading'] {
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.sb-input,
.sb-select {
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 12px;
}

.sb-input {
  flex: 1;
  min-width: 0;
}

.sb-btn {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.sb-btn-primary {
  background: var(--vp-c-brand-3);
  border-color: transparent;
  color: #ffffff;
}

.sb-frame-box {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: 6px;
  overflow: hidden;
  background: #14171c;
  border: 1px solid var(--vp-c-divider);
}

.sb-placeholder {
  padding: 12px;
  text-align: center;
  font-size: 12px;
  color: #8b949e;
  user-select: none;
}

.sb-controls {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sb-ctrl-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 4px;
}

@media (max-width: 480px) {
  .sb-ctrl-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

.sb-ctrl-grid .sb-btn {
  padding: 4px 2px;
  font-size: 11px;
  text-align: center;
}

.sb-seek-row,
.sb-sliders-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  font-size: 11px;
}

.sb-label {
  color: var(--vp-c-text-2);
  font-weight: 600;
  white-space: nowrap;
}

.sb-status-panel {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  font-size: 11px;
}

.sb-status-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sb-status-label {
  min-width: 58px;
  font-weight: 600;
  color: var(--vp-c-text-2);
}

.sb-status-text {
  flex: 1;
  color: var(--vp-c-text-1);
}

.sb-time {
  margin-left: auto;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-2);
}

.sb-sliders {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sb-range {
  flex: 1;
  min-width: 0;
}

.sb-vol {
  flex: 1;
  min-width: 76px;
}

.sb-vol-val {
  font-size: 11px;
  min-width: 34px;
  text-align: right;
  font-variant-numeric: tabular-nums;
  color: var(--vp-c-text-2);
}

.sb-link-btn {
  border: none;
  background: none;
  color: var(--vp-c-danger-1, #ef4444);
  font-size: 12px;
  cursor: pointer;
}
</style>
