<script setup>
import { ref, computed } from 'vue';
import { useData } from 'vitepress';
import platformsData from '../../recipes/platforms.json';
import { translateComments, resolveJsSnippet, formatTime } from '../playground/recipesData.js';
import { useShikiHighlight } from '../playground/useShikiHighlight.js';
import { useSRemoteRuntime } from '../playground/useSRemoteRuntime.js';

const recipeFiles = import.meta.glob('../../recipes/*/*.{html,js}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const { lang, isDark } = useData();
const currentLang = computed(() => (lang.value?.startsWith('vi') ? 'vi' : 'en'));
const dict = computed(() => platformsData.dict?.[currentLang.value] || platformsData.dict?.en || {});

const currentPlatformId = ref(platformsData.platforms[0]?.id || 'youtube');
const activeTab = ref('ready2use');
const playerMountRef = ref(null);
const copiedHtml = ref(false);
const copiedJs = ref(false);

const categories = computed(() => platformsData.categories || []);
const currentPlatform = computed(
  () => platformsData.platforms.find(p => p.id === currentPlatformId.value) || platformsData.platforms[0],
);
const platformNote = computed(() =>
  currentLang.value === 'vi' ? currentPlatform.value?.noteVi || '' : currentPlatform.value?.noteEn || '',
);

function platformsByCategory(catId) {
  return platformsData.platforms.filter(p => p.category === catId);
}

const htmlSnippet = computed(() => {
  const key = `../../recipes/${currentPlatformId.value}/embed.html`;
  const raw = recipeFiles[key] || `<!-- Snippet not available for ${currentPlatformId.value}/embed.html -->`;
  return translateComments(raw, currentLang.value);
});

const jsSnippet = computed(() =>
  resolveJsSnippet(currentPlatformId.value, activeTab.value, currentLang.value, recipeFiles),
);

const jsBlockTitle = computed(() =>
  activeTab.value === 'ready2use'
    ? dict.value.ready2useBlockTitle || 'Setup & Usage (JavaScript)'
    : dict.value.jsBlockTitle || '2. JS Setup / Adapter',
);

const { highlightedHtml, highlightedJs } = useShikiHighlight(htmlSnippet, jsSnippet, isDark);

const {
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
                  {{ statusText || dict.statusReady || 'Ready' }}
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
                  :max="duration"
                  :value="currentTime"
                  step="0.1"
                  @input="onSeekInput"
                  @change="onSeekChange"
                />
                <span class="pg-seek-time">{{ formatTime(currentTime) }} / {{ formatTime(duration) }}</span>
              </div>

              <!-- Extra Controls: Volume, Rate, Modes -->
              <div class="pg-extra-controls">
                <div class="pg-extra-group">
                  <div class="pg-extra-item">
                    <button type="button" class="pg-btn" @click="triggerAction('mute')">
                      {{ dict.btnMute || '🔇 Mute' }}
                    </button>
                    <input
                      type="range"
                      class="pg-vol-slider"
                      min="0"
                      max="1"
                      step="0.01"
                      :value="volume"
                      @input="onVolumeInput"
                      @change="onVolumeChange"
                    />
                    <span class="pg-vol-label">{{ Math.round(volume * 100) }}%</span>
                  </div>
                  <div class="pg-extra-item">
                    <label for="pg-rate-select" class="pg-rate-label">{{ dict.rateLabel || 'Speed:' }}</label>
                    <select id="pg-rate-select" class="pg-select-rate" :value="playbackRate" @change="onRateChange">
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
                  <button type="button" class="pg-btn" @click="triggerAction('pip')">
                    {{ dict.btnPip || '🖼️ PiP' }}
                  </button>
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

<style scoped>
.playground-layout {
  display: grid;
  grid-template-columns: 230px minmax(0, 1fr);
  gap: 20px;
  width: 100%;
  max-width: 1440px;
  margin: 20px auto;
  padding: 0 16px;
  align-items: flex-start;
}

@media (max-width: 992px) {
  .playground-layout {
    grid-template-columns: 1fr;
    padding: 0 12px;
    margin: 16px auto;
  }
}

.pg-sidebar {
  position: sticky;
  top: 80px;
  width: 100%;
}

@media (max-width: 992px) {
  .pg-sidebar {
    position: static;
  }
}

.pg-panel {
  background: var(--vp-c-bg-soft);
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
}

.pg-panel-heading {
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 700;
  color: var(--vp-c-text-1);
  border-bottom: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg-alt);
}

.pg-panel-body {
  padding: 16px;
}

.pg-sidebar-body {
  padding: 6px;
  display: flex;
  flex-direction: column;
}

.pg-category-header {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--vp-c-text-3);
  padding: 8px 8px 4px;
  margin-top: 4px;
  border-top: 1px solid var(--vp-c-divider);
}

.pg-category-header:first-child {
  margin-top: 0;
  padding-top: 4px;
  border-top: none;
}

.pg-platform-item {
  width: 100%;
  text-align: left;
  background: transparent;
  border: 1px solid transparent;
  padding: 6px 10px;
  border-radius: 6px;
  cursor: pointer;
  color: var(--vp-c-text-2);
  font-size: 12.5px;
  font-weight: 500;
  margin-bottom: 2px;
  line-height: 1.35;
  transition: background-color 0.15s, color 0.15s;
}

.pg-platform-item:hover {
  background: var(--vp-c-bg-alt);
  color: var(--vp-c-text-1);
}

.pg-platform-item.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
  font-weight: 600;
}

.pg-split-view {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr);
  gap: 20px;
  align-items: flex-start;
}

@media (max-width: 1100px) {
  .pg-split-view {
    grid-template-columns: 1fr;
  }
}

.pg-code-column {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.pg-tab-group {
  display: inline-flex;
  width: 100%;
  flex-wrap: wrap;
  background: var(--vp-c-bg-alt);
  border-radius: 6px;
  padding: 3px;
  gap: 3px;
  border: 1px solid var(--vp-c-divider);
}

.pg-tab-btn {
  background: transparent;
  border: none;
  color: var(--vp-c-text-2);
  font-size: 12px;
  font-weight: 600;
  padding: 6px 10px;
  border-radius: 4px;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.pg-tab-btn:hover {
  color: var(--vp-c-text-1);
  background: var(--vp-c-bg-soft);
}

.pg-tab-btn.active {
  background: var(--vp-c-brand-1);
  color: #ffffff;
}

.pg-code-block {
  background: var(--vp-code-block-bg, #18181b);
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  overflow: hidden;
}

.pg-code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: var(--vp-c-bg-alt);
  border-bottom: 1px solid var(--vp-c-divider);
}

.pg-code-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.pg-btn-copy {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 9px;
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  border: 1px solid var(--vp-c-divider);
  border-radius: 4px;
  cursor: pointer;
}

.pg-btn-copy:hover {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.pg-code-container :deep(pre) {
  margin: 0;
  padding: 14px;
  overflow: auto;
  max-height: 310px;
  background: var(--vp-code-block-bg, #18181b) !important;
}

.pg-code-container :deep(pre code) {
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
  line-height: 1.5;
  white-space: pre;
}

.pg-preview-column {
  display: flex;
  flex-direction: column;
}

.pg-preview-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.pg-preview-heading {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--vp-c-text-1);
}

.pg-status-badge {
  font-size: 11.5px;
  font-family: var(--vp-font-family-mono);
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--vp-c-brand-soft);
  color: var(--vp-c-brand-1);
  border: 1px solid var(--vp-c-divider);
}

.pg-status-badge.connected {
  background: #ecfdf5;
  color: #047857;
  border-color: #a7f3d0;
}

.pg-player-container {
  background: #09090b;
  border-radius: 8px;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  border: 1px solid var(--vp-c-divider);
}

.pg-player-container :deep(iframe) {
  width: 100%;
  height: 100%;
  border: none;
}

.pg-control-toolbar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 10px;
  padding: 8px 10px;
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
}

.pg-toolbar-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
}

.pg-btn {
  padding: 5px 8px;
  font-size: 12px;
  font-weight: 500;
  border-radius: 4px;
  border: 1px solid var(--vp-c-divider);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s;
}

.pg-btn:hover {
  border-color: var(--vp-c-brand-1);
  background: var(--vp-c-bg-soft);
}

.pg-seek-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
  padding: 7px 10px;
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
}

.pg-seek-slider {
  flex: 1;
  height: 6px;
  cursor: pointer;
  accent-color: var(--vp-c-brand-1);
}

.pg-seek-time {
  font-size: 11.5px;
  font-family: var(--vp-font-family-mono);
  color: var(--vp-c-text-2);
  min-width: 85px;
  text-align: right;
}

.pg-extra-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 8px;
  padding: 7px 10px;
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--vp-c-divider);
  border-radius: 6px;
}

.pg-extra-group,
.pg-extra-actions,
.pg-extra-item {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.pg-vol-slider {
  width: 72px;
  cursor: pointer;
  accent-color: var(--vp-c-brand-1);
}

.pg-vol-label {
  font-size: 11.5px;
  font-family: var(--vp-font-family-mono);
  color: var(--vp-c-text-2);
  min-width: 32px;
}

.pg-rate-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--vp-c-text-1);
}

.pg-select-rate {
  font-size: 12px;
  padding: 3px 6px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 4px;
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  cursor: pointer;
}

.pg-note-box {
  margin-top: 12px;
  padding: 10px 14px;
  border: 1px solid var(--vp-c-divider);
  border-left: 4px solid var(--vp-c-brand-1);
  background: var(--vp-c-brand-soft);
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--vp-c-text-1);
  border-radius: 6px;
}
</style>
