<script setup>
import { computed } from 'vue';
import { useData, withBase } from 'vitepress';
import { formatTime } from '../playground/recipesData.js';
import { useSandboxRuntime } from '../playground/useSandboxRuntime.js';
import '../playground/playground.css';

const TOTAL_SLOTS = 6;

const { lang } = useData();
const isVi = computed(() =>
  String(lang.value || '')
    .toLowerCase()
    .startsWith('vi'),
);

const { t, filterMode, visibleSlots, setMountEl, getSlotStatusLabel, getSlotMediaLabel, loadSlot, removeSlot, sendSlotCommand, sendGlobalCommand } = useSandboxRuntime({
  isVi,
  totalSlots: TOTAL_SLOTS,
  defaultUrl: withBase('/demo-frames/sample-player.html'),
  hostReadyEvent: 'sremote:host:ready',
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
      <section v-for="slot in visibleSlots" :key="slot.slotId" class="sb-card">
        <header class="sb-card-head">
          <span class="sb-slot-id">Slot {{ slot.num }} · <code>{{ slot.slotId }}</code></span>
          <span class="sb-badge" :data-status="slot.connectionStatus">{{ getSlotStatusLabel(slot) }}</span>
        </header>

        <form class="sb-url-row" @submit.prevent="loadSlot(slot)">
          <input v-model="slot.url" type="text" class="sb-input" :placeholder="t.urlPlaceholder" />
          <button type="submit" class="sb-btn sb-btn-primary">{{ t.load }}</button>
          <button type="button" class="sb-btn" @click="removeSlot(slot, true)">{{ t.clear }}</button>
        </form>

        <div :ref="el => setMountEl(slot.slotId, el)" class="sb-frame-box">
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
