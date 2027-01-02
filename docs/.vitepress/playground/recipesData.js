import commentsDict from '../../recipes/comments-i18n.json' with { type: 'json' };

export const READY2USE_PROVIDERS = {
  youtube: { mod: 'youtube', opts: "id: 'dQw4w9WgXcQ'" },
  vimeo: { mod: 'vimeo', opts: "id: '76979871'" },
  soundcloud: { mod: 'soundcloud', opts: "url: 'https://api.soundcloud.com/tracks/293'" },
  spotify: { mod: 'spotify', opts: "id: 'spotify:track:4cOdK2wGLETKBW3PvgPWqT'" },
  dailymotion: { mod: 'dailymotion', opts: "id: 'x7tgad0'" },
  twitch: { mod: 'twitch', opts: "channel: 'monstercat', twitch_parent: window.location.hostname" },
  mixcloud: { mod: 'mixcloud', opts: "id: '/spartacus/party-time/'" },
  tiktok: { mod: 'tiktok', opts: "id: '6718335390845095173'" },
  niconico: { mod: 'niconico', opts: "id: 'so46693656'" },
  bilibili: { mod: 'bilibili', opts: "id: 'BV1xx411c7mD'" },
  facebook: { mod: 'facebook', opts: "url: 'https://www.facebook.com/facebook/videos/10153231379946729/'" },
  twitter: { mod: 'twitter', opts: "id: '20', theme: 'dark'" },
  peertube: { mod: 'peertube', opts: "url: 'https://peertube.tv/videos/watch/78e0e6aa-d575-4752-9ef8-e047c870233d'" },
  rumble: { mod: 'rumble', opts: "id: 'v397yeg'" },
  kick: { mod: 'kick', opts: "channel: 'xqc'" },
  streamable: { mod: 'streamable', opts: "id: 'moo'" },
  odysee: { mod: 'odysee', opts: "id: '@lbry:3f/lbry-in-a-nutshell:1'" },
  bandcamp: { mod: 'bandcamp', opts: "album: '2747195448'" },
};

export function getProviderPresets(hostname = 'localhost') {
  return {
    youtube: { id: 'dQw4w9WgXcQ', autoplay: true, muted: true },
    vimeo: { id: '76979871', autoplay: true, muted: true },
    soundcloud: { url: 'https://api.soundcloud.com/tracks/293', autoplay: true, soundcloud_showTeaser: false },
    dailymotion: { id: 'x7tgad0', autoplay: true, muted: true },
    spotify: { id: 'spotify:track:4cOdK2wGLETKBW3PvgPWqT', compact: true },
    twitch: { channel: 'the8bitdrummer', autoplay: true, muted: true, twitch_parent: hostname },
    mixcloud: { id: '/spartacus/party-time/', autoplay: true, mixcloud_mini: true, hideCover: true },
    tiktok: { id: '6718335390845095173', autoplay: true },
    niconico: { id: 'so46693656', autoplay: true },
    bilibili: { id: 'BV1xx411c7mD', autoplay: true },
    facebook: { url: 'https://www.facebook.com/facebook/videos/10153231379946729/', facebook_showText: false },
    twitter: { id: '20', theme: 'dark' },
    peertube: { url: 'https://peertube.tv/videos/watch/78e0e6aa-d575-4752-9ef8-e047c870233d' },
    rumble: { id: 'v397yeg' },
    kick: { channel: 'xqc' },
    streamable: { id: 'moo' },
    odysee: { id: '@lbry:3f/lbry-in-a-nutshell:1' },
    bandcamp: { album: '2747195448' },
  };
}

/**
 * Replace `[cmt_*]` placeholder tokens in recipe snippets with localized comments.
 */
export function translateComments(codeText, targetLang) {
  if (!codeText || typeof codeText !== 'string') return '';
  return codeText.replace(/\/\/\s*\[(cmt_[a-zA-Z0-9_]+)\]/g, (match, tag) => {
    const entry = commentsDict[tag];
    return entry?.[targetLang] || match;
  });
}

/**
 * Generate the `@sremote/ready2use` snippet for a given platform and language.
 */
export function generateReady2UseSnippet(platformId, targetLang) {
  const info = READY2USE_PROVIDERS[platformId] || { mod: platformId, opts: "id: '123'" };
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

/**
 * Resolve HTML or JS snippet for the active platform/tab/language.
 */
export function resolveJsSnippet(platformId, tab, targetLang, recipeFiles) {
  if (tab === 'ready2use') {
    return generateReady2UseSnippet(platformId, targetLang);
  }
  const filename = tab === 'sdk' ? 'sdk.js' : 'vanilla.js';
  const key = `../../recipes/${platformId}/${filename}`;
  const raw = recipeFiles[key] || `// Snippet not available for ${platformId}/${filename}`;
  return translateComments(raw, targetLang).replace(
    /import\s*\{\s*sremote\s*\}\s*from\s*["']\/packages\/wrapper\/src\/index\.js["'];?/g,
    'import { sremote } from "@sremote/sdk";',
  );
}

export function formatTime(sec) {
  const n = Number(sec);
  if (!n || Number.isNaN(n) || !Number.isFinite(n) || n < 0) return '0:00';
  const m = Math.floor(n / 60);
  const s = Math.floor(n % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
