<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useData, withBase } from 'vitepress';
import platformsData from '../../recipes/platforms.json';
import commentsDict from '../../recipes/comments-i18n.json';

const recipeFiles = import.meta.glob('../../recipes/*/*.{html,js}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

const { lang } = useData();
const currentLang = computed(() => (lang.value?.startsWith('vi') ? 'vi' : 'en'));
const dict = computed(() => platformsData.dict?.[currentLang.value] || platformsData.dict?.en || {});

const currentPlatformId = ref(platformsData.platforms[0]?.id || 'youtube');
const activeTab = ref('ready2use'); // 'ready2use' | 'sdk' | 'vanilla'
const playerMountRef = ref(null);

const statusText = ref('');
const statusConnected = ref(false);
const currentTime = ref(0);
const duration = ref(100);
const isSeeking = ref(false);
const volume = ref(1);
const playbackRate = ref(1);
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

function translateComments(codeText, targetLang) {
  if (!codeText || typeof codeText !== 'string') return '';
  return codeText.replace(/\/\/\s*\[(cmt_[a-zA-Z0-9_]+)\]/g, (match, tag) => {
    const entry = commentsDict[tag];
    return entry?.[targetLang] || match;
  });
}

function readRecipeFile(platformId, filename) {
  const key = `../../recipes/${platformId}/${filename}`;
  return recipeFiles[key] || `// Snippet not available for ${platformId}/${filename}`;
}

const ready2UseProviders = {
  youtube: { mod: 'youtube', opts: "videoId: 'dQw4w9WgXcQ'" },
  vimeo: { mod: 'vimeo', opts: "videoId: '76979871'" },
  soundcloud: { mod: 'soundcloud', opts: "trackUrl: 'https://api.soundcloud.com/tracks/293'" },
  spotify: { mod: 'spotify', opts: "uri: 'spotify:track:4cOdK2wGLETKBW3PvgPWqT'" },
  dailymotion: { mod: 'dailymotion', opts: "video: 'x7tgad0'" },
  twitch: { mod: 'twitch', opts: "channel: 'monstercat', parent: window.location.hostname" },
  mixcloud: { mod: 'mixcloud', opts: "feed: '/spartacus/party-time/'" },
  tiktok: { mod: 'tiktok', opts: "videoId: '6718335390845095173'" },
  niconico: { mod: 'niconico', opts: "watchId: 'so46693656'" },
  bilibili: { mod: 'bilibili', opts: "bvid: 'BV1xx411c7mD'" },
  facebook: { mod: 'facebook', opts: "videoUrl: 'https://www.facebook.com/facebook/videos/10153231379946729/'" },
  twitter: { mod: 'twitter', opts: "tweetId: '20', theme: 'dark'" },
  peertube: { mod: 'peertube', opts: "videoUrl: 'https://peertube.tv/videos/watch/78e0e6aa-d575-4752-9ef8-e047c870233d'" },
  rumble: { mod: 'rumble', opts: "video: 'v397yeg'" },
  kick: { mod: 'kick', opts: "channel: 'xqc'" },
  streamable: { mod: 'streamable', opts: "shortcode: 'moo'" },
  odysee: { mod: 'odysee', opts: "video: '@lbry:3f/lbry-in-a-nutshell:1'" },
  bandcamp: { mod: 'bandcamp', opts: "albumId: '2747195448'" },
};

function generateReady2UseSnippet(platformId, targetLang) {
  const info = ready2UseProviders[platformId] || { mod: platformId, opts: "id: '123'" };
  const rawTemplate = `// [cmt_install_ready2use]
import { ${info.mod} } from '@sremote/ready2use';

// [cmt_mount_auto]
const { remote, player, destroy } = await ${info.mod}.mount('#player-mount-point', {
  ${info.opts}
});

// [cmt_control_via_client]
await remote.play();
await remote.seek(30);
await remote.volume(0.8);

// [cmt_listen_realtime]
remote.on('timeupdate', ({ state }) => {
  console.log('// [cmt_progress_log]', state.currentTime, '/', state.duration);
});`;
  return translateComments(rawTemplate, targetLang);
}

const htmlSnippet = computed(() => {
  const raw = readRecipeFile(currentPlatformId.value, 'embed.html');
  return translateComments(raw, currentLang.value);
});

const jsSnippet = computed(() => {
  if (activeTab.value === 'ready2use') {
    return generateReady2UseSnippet(currentPlatformId.value, currentLang.value);
  }
  const filename = activeTab.value === 'sdk' ? 'sdk.js' : 'vanilla.js';
  const raw = readRecipeFile(currentPlatformId.value, filename);
  return translateComments(raw, currentLang.value).replace(
    /import\s*\{\s*sremote\s*\}\s*from\s*["']\/packages\/wrapper\/src\/index\.js["'];?/g,
    'import { sremote } from "@sremote/sdk";',
  );
});

const jsBlockTitle = computed(() =>
  activeTab.value === 'ready2use'
    ? dict.value.ready2useBlockTitle || 'Setup & Usage (JavaScript)'
    : dict.value.jsBlockTitle || '2. JS Setup / Adapter',
);

function formatTime(sec) {
  const n = Number(sec);
  if (!n || Number.isNaN(n) || !Number.isFinite(n)) return '0:00';
  const m = Math.floor(n / 60);
  const s = Math.floor(n % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

async function copySnippet(type) {
  const text = type === 'html' ? htmlSnippet.value : jsSnippet.value;
  if (typeof navigator === 'undefined' || !navigator.clipboard) return;
  try {
    await navigator.clipboard.writeText(text);
    if (type === 'html') {
      copiedHtml.value = true;
      setTimeout(() => {
        copiedHtml.value = false;
      }, 2000);
    } else {
      copiedJs.value = true;
      setTimeout(() => {
        copiedJs.value = false;
      }, 2000);
    }
  } catch (err) {
    console.warn('[RecipesPlayground] Copy failed:', err);
  }
}

// --- Client-only SRemote runtime ---
let sdkMod = null;
let ready2useMod = null;
let activeSession = null;
let liveTimeSyncTimer = null;
let mountToken = 0;
let listenersBound = false;

const providerPresets = {
  youtube: { videoId: 'dQw4w9WgXcQ', playerVars: { autoplay: 1, mute: 1 } },
  vimeo: { videoId: '76979871', autoplay: true, muted: true },
  soundcloud: { trackUrl: 'https://api.soundcloud.com/tracks/293', auto_play: true, showTeaser: false },
  dailymotion: { video: 'x7tgad0', autoplay: true, mute: true },
  spotify: { uri: 'spotify:track:4cOdK2wGLETKBW3PvgPWqT', compact: true },
  twitch: {
    channel: 'the8bitdrummer',
    autoplay: true,
    muted: true,
    parent: typeof window !== 'undefined' ? window.location.hostname || 'localhost' : 'localhost',
  },
  mixcloud: { feed: '/spartacus/party-time/', autoplay: true, mini: true, hideCover: true },
  tiktok: { videoId: '6718335390845095173', autoplay: true },
  niconico: { watchId: 'so46693656', autoplay: true },
  bilibili: { bvid: 'BV1xx411c7mD', autoplay: true },
  facebook: { videoUrl: 'https://www.facebook.com/facebook/videos/10153231379946729/', showText: false },
  twitter: { tweetId: '20', theme: 'dark' },
  peertube: { videoUrl: 'https://peertube.tv/videos/watch/78e0e6aa-d575-4752-9ef8-e047c870233d' },
  rumble: { video: 'v397yeg' },
  kick: { channel: 'xqc' },
  streamable: { shortcode: 'moo' },
  odysee: { video: '@lbry:3f/lbry-in-a-nutshell:1' },
  bandcamp: { albumId: '2747195448' },
};

function getSRemote() {
  if (sdkMod?.sremote) return sdkMod.sremote;
  if (typeof window !== 'undefined') return window.sremote || null;
  return null;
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
  bindSRemoteListeners();
}

function handleAccept(data) {
  const instanceId = data?.instanceId || 'media';
  statusText.value = `Connected: ${instanceId}`;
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

function bindSRemoteListeners() {
  if (listenersBound) return;
  const client = getSRemote();
  if (client && typeof client.on === 'function') {
    client.on('accept', handleAccept);
    client.on('timeupdate', handleTimeUpdate);
    listenersBound = true;
  }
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

async function mountCurrentPlatform(platformId) {
  if (typeof window === 'undefined') return;
  const token = ++mountToken;
  await ensureLibs();
  if (token !== mountToken) return;

  const container = playerMountRef.value;
  if (!container) return;

  cleanupRuntime();
  container.innerHTML = '';

  const sremoteClient = getSRemote();
  if (sremoteClient?.adapters?.unregister) {
    sremoteClient.adapters.unregister();
  } else if (typeof sremoteClient?.removeAdapter === 'function') {
    sremoteClient.removeAdapter();
  }

  statusText.value = dict.value.statusReady || 'Ready';
  statusConnected.value = false;
  currentTime.value = 0;
  duration.value = 100;

  if (ready2useMod?.[platformId] && typeof ready2useMod[platformId].mount === 'function') {
    try {
      const options = { ...(providerPresets[platformId] || {}), sremote: sremoteClient };
      const session = await ready2useMod[platformId].mount(container, options);
      if (token !== mountToken) {
        session?.destroy?.();
        return;
      }
      activeSession = session;

      if (session.adapter) {
        const origEmit = typeof session.adapter.emit === 'function' ? session.adapter.emit.bind(session.adapter) : null;
        session.adapter.emit = (event, payload) => {
          if (origEmit) {
            try {
              origEmit(event, payload);
            } catch {}
          }
          if (sremoteClient && typeof sremoteClient.emit === 'function') {
            sremoteClient.emit(event, payload);
          }
        };
      }

      startLiveProgressSync(session);

      if (sremoteClient && typeof sremoteClient.hello === 'function') {
        try {
          const iframeEl =
            session.iframe ||
            (session.element?.tagName === 'IFRAME' ? session.element : session.element?.querySelector('iframe'));
          if (iframeEl?.contentWindow) {
            sremoteClient.hello({ target: iframeEl.contentWindow });
          } else {
            sremoteClient.hello();
          }
        } catch {
          sremoteClient.hello?.();
        }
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

  // Fallback for HTML5 or native iframe
  const iframe = document.createElement('iframe');
  iframe.id = `raw-player-frame-${platformId}`;
  iframe.src = platformId === 'html5' ? withBase('/demo-frames/sample-player.html') : 'about:blank';
  iframe.allow = 'autoplay; fullscreen; picture-in-picture';
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = 'none';

  iframe.addEventListener('load', () => {
    if (sremoteClient && typeof sremoteClient.hello === 'function') {
      try {
        sremoteClient.hello({ target: iframe.contentWindow });
      } catch {
        sremoteClient.hello();
      }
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

function selectPlatform(id) {
  currentPlatformId.value = id;
}

function reloadCurrentPlayer() {
  statusText.value = `${dict.value.statusCommand || 'Command'}: reloadCurrentPlayer()`;
  mountCurrentPlatform(currentPlatformId.value);
}

function triggerAction(action, arg) {
  statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.${action}(${arg !== undefined ? JSON.stringify(arg) : ''})`;
  const sremoteClient = getSRemote();
  if (!sremoteClient) return;

  if (action === 'seek' && typeof sremoteClient.seek === 'function') {
    sremoteClient.seek(arg);
  } else if (action === 'volume' && typeof sremoteClient.volume === 'function') {
    sremoteClient.volume(arg);
  } else if (action === 'mute' && typeof sremoteClient.mute === 'function') {
    sremoteClient.mute(arg);
  } else if (action === 'pip' && typeof sremoteClient.pip === 'function') {
    sremoteClient.pip(arg);
  } else if (action === 'fullscreen') {
    if (typeof sremoteClient.fullscreen === 'function') {
      sremoteClient.fullscreen(arg);
    } else if (typeof sremoteClient.fs === 'function') {
      sremoteClient.fs(arg);
    } else if (typeof document !== 'undefined') {
      const mountPoint = playerMountRef.value;
      if (mountPoint && !document.fullscreenElement) {
        mountPoint.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  } else if (action === 'stop') {
    if (typeof sremoteClient.stop === 'function') {
      sremoteClient.stop();
    } else if (typeof sremoteClient.pause === 'function') {
      sremoteClient.pause();
      if (typeof sremoteClient.seekTo === 'function') sremoteClient.seekTo(0);
    }
  } else if (action === 'next' && typeof sremoteClient.next === 'function') {
    sremoteClient.next();
  } else if (action === 'previous' && typeof sremoteClient.previous === 'function') {
    sremoteClient.previous();
  } else if (action === 'shuffle' && typeof sremoteClient.shuffle === 'function') {
    sremoteClient.shuffle();
  } else if (action === 'repeat' && typeof sremoteClient.repeat === 'function') {
    sremoteClient.repeat();
  } else if (typeof sremoteClient[action] === 'function') {
    sremoteClient[action]();
  }
}

function onSeekInput(e) {
  isSeeking.value = true;
  currentTime.value = Number(e.target.value);
}

function onSeekChange(e) {
  isSeeking.value = false;
  const sec = Number(e.target.value);
  statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.seekTo(${sec.toFixed(1)})`;
  const client = getSRemote();
  if (client && typeof client.seekTo === 'function') {
    client.seekTo(sec);
  }
}

function onVolumeInput(e) {
  volume.value = Number(e.target.value);
}

function onVolumeChange(e) {
  const vol = Number(e.target.value);
  volume.value = vol;
  statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.volume(${vol.toFixed(2)})`;
  const client = getSRemote();
  if (client && typeof client.volume === 'function') {
    client.volume(vol);
  }
}

function onRateChange(e) {
  const rate = Number(e.target.value);
  playbackRate.value = rate;
  statusText.value = `${dict.value.statusCommand || 'Command'}: sremote.playbackRate(${rate})`;
  const client = getSRemote();
  if (client && typeof client.playbackRate === 'function') {
    client.playbackRate(rate);
  }
}

watch(currentPlatformId, id => {
  mountCurrentPlatform(id);
});

onMounted(() => {
  statusText.value = dict.value.statusReady || 'Ready';
  mountCurrentPlatform(currentPlatformId.value);
});

onBeforeUnmount(() => {
  const client = getSRemote();
  if (listenersBound && client && typeof client.off === 'function') {
    client.off('accept', handleAccept);
    client.off('timeupdate', handleTimeUpdate);
    listenersBound = false;
  }
  cleanupRuntime();
});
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
                  <pre><code>{{ htmlSnippet }}</code></pre>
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
                  <pre><code>{{ jsSnippet }}</code></pre>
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
  background: #18181b;
  border: 1px solid #27272a;
  border-radius: 8px;
  overflow: hidden;
}

.pg-code-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  background: #27272a;
  border-bottom: 1px solid #3f3f46;
}

.pg-code-title {
  font-size: 12px;
  font-weight: 600;
  color: #e4e4e7;
}

.pg-btn-copy {
  font-size: 11px;
  font-weight: 600;
  padding: 3px 9px;
  background: #3f3f46;
  color: #f4f4f5;
  border: 1px solid #52525b;
  border-radius: 4px;
  cursor: pointer;
}

.pg-btn-copy:hover {
  background: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
  color: #ffffff;
}

.pg-code-container pre {
  margin: 0;
  padding: 14px;
  overflow: auto;
  max-height: 310px;
  background: #18181b;
}

.pg-code-container pre code {
  color: #e4e4e7;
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
