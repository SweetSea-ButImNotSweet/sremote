<script setup>
import { ref, computed } from 'vue';
import { useData } from 'vitepress';
import platformsData from '../../recipes/platforms.json';
import { translateComments, resolveJsSnippet, formatTime } from '../playground/recipesData.js';
import { useShikiHighlight } from '../playground/useShikiHighlight.js';
import { useSRemoteRuntime } from '../playground/useSRemoteRuntime.js';
import '../playground/playground.css';

const recipeFiles = import.meta.glob('../../recipes/*/*.{html,js}', { query: '?raw', import: 'default', eager: true });

const { lang, isDark } = useData();
const currentLang = computed(() => (lang.value?.startsWith('vi') ? 'vi' : 'en'));
const dict = computed(() => platformsData.dict?.[currentLang.value] || platformsData.dict?.en || {});

const currentPlatformId = ref(platformsData.platforms[0]?.id || 'youtube');
const activeTab = ref('ready2use');
const playerMountRef = ref(null);
const copiedHtml = ref(false);
const copiedJs = ref(false);

const categories = computed(() => platformsData.categories || []);
const currentPlatform = computed(() => platformsData.platforms.find(p => p.id === currentPlatformId.value) || platformsData.platforms[0]);
const platformNote = computed(() => (currentLang.value === 'vi' ? currentPlatform.value?.noteVi || '' : currentPlatform.value?.noteEn || ''));

function platformsByCategory(catId) {
  return platformsData.platforms.filter(p => p.category === catId);
}

const htmlSnippet = computed(() => {
  const key = `../../recipes/${currentPlatformId.value}/embed.html`;
  const raw = recipeFiles[key] || `<!-- Snippet not available for ${currentPlatformId.value}/embed.html -->`;
  return translateComments(raw, currentLang.value);
});

const jsSnippet = computed(() => resolveJsSnippet(currentPlatformId.value, activeTab.value, currentLang.value, recipeFiles));

const jsBlockTitle = computed(() =>
  activeTab.value === 'ready2use' ? dict.value.ready2useBlockTitle || 'Setup & Usage (JavaScript)' : dict.value.jsBlockTitle || '2. JS Setup / Adapter',
);

const { highlightedHtml, highlightedJs } = useShikiHighlight(htmlSnippet, jsSnippet, isDark);

const {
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
} = useSRemoteRuntime(currentPlatformId, playerMountRef, dict);

function selectPlatform(id) {
  currentPlatformId.value = id;
}

async function copySnippet(type) {
  const text = type === 'html' ? htmlSnippet.value : jsSnippet.value;
  if (typeof navigator === 'undefined' || !navigator.clipboard) return;
  try {
    await navigator.clipboard.writeText(text);
    const targetRef = type === 'html' ? copiedHtml : copiedJs;
    targetRef.value = true;
    setTimeout(() => {
      targetRef.value = false;
    }, 2000);
  } catch (err) {
    console.warn('[RecipesPlayground] Copy failed:', err);
  }
}
</script>

<template>
  <div class="playground-layout">
    <!-- Left Sidebar: Platform Selector -->
    <aside class="pg-sidebar">
      <div class="pg-panel">
        <div class="pg-panel-heading">
          <span>{{ dict.sidebarTitle || 'Supported Platforms' }}</span>
        </div>
        <div class="pg-panel-body pg-sidebar-body">
          <template v-for="cat in categories" :key="cat.id">
            <div class="pg-category-header">
              {{ currentLang === 'en' ? cat.titleEn : cat.titleVi }}
            </div>
            <button
              v-for="plat in platformsByCategory(cat.id)"
              :key="plat.id"
              type="button"
              class="pg-platform-item"
              :class="{ active: plat.id === currentPlatformId }"
              @click="selectPlatform(plat.id)"
            >
              {{ plat.name }}
            </button>
          </template>
        </div>
      </div>
    </aside>

    <!-- Main Workspace -->
    <main class="pg-main">
      <div class="pg-panel">
        <div class="pg-panel-body">
          <div class="pg-split-view">
            <!-- Left Column: Code Generator -->
            <div class="pg-code-column">
              <div class="pg-tabs-row">
                <div class="pg-tab-group" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    class="pg-tab-btn"
                    :class="{ active: activeTab === 'ready2use' }"
                    @click="activeTab = 'ready2use'"
                  >
                    ✨ @sremote/ready2use
                  </button>
                  <button
                    type="button"
                    role="tab"
                    class="pg-tab-btn"
                    :class="{ active: activeTab === 'sdk' }"
                    @click="activeTab = 'sdk'"
                  >
                    ⚡ @sremote/sdk
                  </button>
                  <button
                    type="button"
                    role="tab"
                    class="pg-tab-btn"
                    :class="{ active: activeTab === 'vanilla' }"
                    @click="activeTab = 'vanilla'"
                  >
                    🌐 Vanilla (window.sremote)
                  </button>
                </div>
              </div>

              <!-- Block 1: HTML Embed (hidden for ready2use) -->
              <div v-show="activeTab !== 'ready2use'" class="pg-code-block">
                <div class="pg-code-header">
                  <span class="pg-code-title">{{ dict.htmlBlockTitle || '1. HTML Embed Snippet' }}</span>
                  <button type="button" class="pg-btn-copy" @click="copySnippet('html')">
                    {{ copiedHtml ? (dict.copied || 'Copied!') : (dict.copyHtmlBtn || 'Copy HTML') }}
                  </button>
                </div>
                <div class="pg-code-container">
                  <div v-if="highlightedHtml" v-html="highlightedHtml"></div>
                  <pre v-else><code>{{ htmlSnippet }}</code></pre>
                </div>
              </div>

              <!-- Block 2: JS Setup / Adapter -->
              <div class="pg-code-block">
                <div class="pg-code-header">
                  <span class="pg-code-title">{{ jsBlockTitle }}</span>
                  <button type="button" class="pg-btn-copy" @click="copySnippet('js')">
                    {{ copiedJs ? (dict.copied || 'Copied!') : (dict.copyJsBtn || 'Copy JS') }}
                  </button>
                </div>
                <div class="pg-code-container">
                  <div v-if="highlightedJs" v-html="highlightedJs"></div>
                  <pre v-else><code>{{ jsSnippet }}</code></pre>
                </div>
              </div>
            </div>

            <!-- Right Column: Live Preview & Controls -->
            <div class="pg-preview-column">
              <div class="pg-preview-header">
                <h4 class="pg-preview-heading">{{ dict.livePreview || 'Live Preview' }}</h4>
                <span class="pg-status-badge" :class="{ connected: statusConnected }">
                  {{ mediaState.isLive ? '🔴 LIVE · ' : '' }}{{ statusText || dict.statusReady || 'Ready' }}
                </span>
              </div>

              <div ref="playerMountRef" id="player-mount-point" class="pg-player-container"></div>

              <!-- Playback Controls -->
              <div class="pg-control-toolbar">
                <div class="pg-toolbar-row">
                  <button type="button" class="pg-btn" @click="triggerAction('toggle')">
                    {{ dict.btnToggle || '🔄 Toggle' }}
                  </button>
                  <button type="button" class="pg-btn" @click="triggerAction('play')">
                    {{ dict.btnPlay || '▶ Play' }}
                  </button>
                  <button type="button" class="pg-btn" @click="triggerAction('pause')">
                    {{ dict.btnPause || '⏸ Pause' }}
                  </button>
                  <button type="button" class="pg-btn" @click="triggerAction('stop')">
                    {{ dict.btnStop || '⏹ Stop' }}
                  </button>
                </div>
                <div class="pg-toolbar-row">
                  <button type="button" class="pg-btn" @click="triggerAction('previous')">⏮ Prev</button>
                  <button type="button" class="pg-btn" @click="triggerAction('seek', -10)">
                    {{ dict.btnSeekBack || '⏪ -10s' }}
                  </button>
                  <button type="button" class="pg-btn" @click="triggerAction('seek', 10)">
                    {{ dict.btnSeekFwd || '⏩ +10s' }}
                  </button>
                  <button type="button" class="pg-btn" @click="triggerAction('next')">⏭ Next</button>
                </div>
              </div>

              <!-- Seekbar -->
              <div class="pg-seek-bar">
                <input
                  type="range"
                  class="pg-seek-slider"
                  min="0"
                  :max="mediaState.duration"
                  :value="mediaState.currentTime"
                  step="0.1"
                  @input="onSeekInput"
                  @change="onSeekChange"
                />
                <span class="pg-seek-time">{{ formatTime(mediaState.currentTime) }} / {{ formatTime(mediaState.duration) }}</span>
              </div>

              <!-- Extra Controls: Volume, Rate, Modes -->
              <div class="pg-extra-controls">
                <div class="pg-extra-group">
                  <div class="pg-extra-item">
                    <button type="button" class="pg-btn" @click="triggerAction('mute')">
                      {{ mediaState.muted ? '🔊 Unmute' : (dict.btnMute || '🔇 Mute') }}
                    </button>
                    <input
                      type="range"
                      class="pg-vol-slider"
                      min="0"
                      max="1"
                      step="0.01"
                      :value="mediaState.volume"
                      @input="onVolumeInput"
                      @change="onVolumeChange"
                    />
                    <span class="pg-vol-label">{{ Math.round(mediaState.volume * 100) }}%</span>
                  </div>
                  <div class="pg-extra-item">
                    <label for="pg-rate-select" class="pg-rate-label">{{ dict.rateLabel || 'Speed:' }}</label>
                    <select id="pg-rate-select" class="pg-select-rate" :value="mediaState.playbackRate" @change="onRateChange">
                      <option value="0.5">0.5x</option>
                      <option value="0.75">0.75x</option>
                      <option value="1">1.0x</option>
                      <option value="1.25">1.25x</option>
                      <option value="1.5">1.5x</option>
                      <option value="2">2.0x</option>
                    </select>
                  </div>
                </div>
                <div class="pg-extra-actions">
                  <button type="button" class="pg-btn" @click="triggerAction('shuffle')">🔀 Shuffle</button>
                  <button type="button" class="pg-btn" @click="triggerAction('repeat')">🔁 Repeat</button>
                  <button type="button" class="pg-btn" @click="triggerAction('fullscreen')">
                    {{ dict.btnFullscreen || '⛶ Fullscreen' }}
                  </button>
                  <button type="button" class="pg-btn" @click="reloadCurrentPlayer">
                    {{ dict.btnReload || '🔁 Reload' }}
                  </button>
                </div>
              </div>

              <!-- Context Note Box (plain text) -->
              <div v-if="platformNote" class="pg-note-box">
                {{ platformNote }}
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
