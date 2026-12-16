import { ERROR_CODE } from '../protocol/result.js';

const valid = value => ({ ok: true, value });
const invalid = message => ({ ok: false, code: ERROR_CODE.INVALID_ARGUMENT, message });

const isFiniteNum = v => typeof v === 'number' && Number.isFinite(v);
const isOptBool = v => v === undefined || typeof v === 'boolean';

/**
 * Canonical Action Registry — Single Source of Truth for SRemote actions.
 * Primary IDs follow SRemote's canonical naming; HTML5 MediaElement primitives
 * and legacy spellings are declared in `html5Aliases` and `aliases`.
 */
export const ACTION_REGISTRY = Object.freeze({
  play: Object.freeze({
    id: 'play',
    aliases: [],
    html5Aliases: [],
    kind: 'command',
    category: 'playback',
    adapterMethods: ['play'],
    polyfillRequires: [],
    emits: ['play'],
    validate: () => valid(undefined),
  }),

  pause: Object.freeze({
    id: 'pause',
    aliases: [],
    html5Aliases: [],
    kind: 'command',
    category: 'playback',
    adapterMethods: ['pause'],
    polyfillRequires: [],
    emits: ['pause'],
    validate: () => valid(undefined),
  }),

  toggle: Object.freeze({
    id: 'toggle',
    aliases: [],
    html5Aliases: [],
    kind: 'toggle',
    category: 'playback',
    adapterMethods: ['toggle'],
    polyfillRequires: [['play'], ['pause']],
    emits: ['play', 'pause'],
    validate: () => valid(undefined),
  }),

  stop: Object.freeze({
    id: 'stop',
    aliases: [],
    html5Aliases: [],
    kind: 'command',
    category: 'playback',
    adapterMethods: ['stop'],
    polyfillRequires: [['pause']],
    emits: ['pause', 'stop'],
    validate: () => valid(undefined),
  }),

  seek: Object.freeze({
    id: 'seek',
    aliases: ['seekForward', 'seekBackward'],
    html5Aliases: ['seekforward', 'seekbackward'],
    kind: 'command',
    category: 'timeline',
    adapterMethods: ['seek'],
    polyfillRequires: [['seekTo', 'setCurrentTime']],
    emits: ['seeking', 'seeked'],
    validate: v => (isFiniteNum(v) ? valid(v) : invalid('seek requires a finite number offset in seconds')),
  }),

  seekTo: Object.freeze({
    id: 'seekTo',
    aliases: ['seekto', 'seek_to'],
    html5Aliases: ['currentTime', 'currenttime'],
    kind: 'command',
    category: 'timeline',
    adapterMethods: ['seekTo', 'setCurrentTime'],
    polyfillRequires: [['seek']],
    emits: ['seeking', 'seeked'],
    validate: v => (isFiniteNum(v) && v >= 0 ? valid(v) : invalid('seekTo requires a non-negative finite number in seconds')),
  }),

  seekToLive: Object.freeze({
    id: 'seekToLive',
    aliases: ['seektolive', 'seek_to_live'],
    html5Aliases: [],
    kind: 'command',
    category: 'timeline',
    adapterMethods: ['seekToLive', 'seekTo', 'setCurrentTime'],
    polyfillRequires: [],
    emits: ['seeked'],
    validate: () => valid(undefined),
  }),

  volume: Object.freeze({
    id: 'volume',
    aliases: ['setVolume'],
    html5Aliases: [],
    kind: 'command',
    category: 'audio',
    adapterMethods: ['setVolume', 'volume'],
    polyfillRequires: [],
    emits: ['volumechange'],
    validate: v => (isFiniteNum(v) && v >= 0 && v <= 1 ? valid(v) : invalid('volume requires a finite number between 0 and 1')),
  }),

  mute: Object.freeze({
    id: 'mute',
    aliases: ['setMuted'],
    html5Aliases: ['muted'],
    kind: 'toggle',
    category: 'audio',
    adapterMethods: ['setMuted', 'mute'],
    polyfillRequires: [['setVolume', 'volume']],
    emits: ['volumechange'],
    validate: v => (isOptBool(v) ? valid(v) : invalid('mute requires a boolean or undefined')),
  }),

  speed: Object.freeze({
    id: 'speed',
    aliases: ['rate', 'setSpeed', 'setPlaybackRate'],
    html5Aliases: ['playbackRate', 'playbackrate'],
    kind: 'command',
    category: 'playback',
    adapterMethods: ['setPlaybackRate', 'playbackRate', 'setSpeed', 'speed'],
    polyfillRequires: [],
    emits: ['ratechange'],
    validate: v => (isFiniteNum(v) && v > 0 && v <= 16 ? valid(v) : invalid('speed requires a finite number in (0, 16]')),
  }),

  enterPip: Object.freeze({
    id: 'enterPip',
    aliases: ['enterpip'],
    html5Aliases: ['requestPictureInPicture', 'enterpictureinpicture'],
    kind: 'command',
    category: 'viewport',
    adapterMethods: ['requestPip', 'pip'],
    polyfillRequires: [],
    emits: ['enterpictureinpicture'],
    validate: v => (isOptBool(v) ? valid(v) : invalid('enterPip requires a boolean or undefined')),
  }),

  exitPip: Object.freeze({
    id: 'exitPip',
    aliases: ['exitpip'],
    html5Aliases: ['exitPictureInPicture', 'leavepictureinpicture'],
    kind: 'command',
    category: 'viewport',
    adapterMethods: ['requestPip', 'pip'],
    polyfillRequires: [],
    emits: ['leavepictureinpicture'],
    validate: v => (isOptBool(v) ? valid(v) : invalid('exitPip requires a boolean or undefined')),
  }),

  pip: Object.freeze({
    id: 'pip',
    aliases: [],
    html5Aliases: [],
    kind: 'toggle',
    category: 'viewport',
    adapterMethods: ['requestPip', 'pip'],
    polyfillRequires: [],
    emits: ['enterpictureinpicture', 'leavepictureinpicture'],
    validate: v => (isOptBool(v) ? valid(v) : invalid('pip requires a boolean or undefined')),
  }),

  enterFullscreen: Object.freeze({
    id: 'enterFullscreen',
    aliases: ['enterfullscreen', 'requestFullscreen', 'requestfullscreen'],
    html5Aliases: ['webkitRequestFullscreen', 'webkitEnterFullscreen'],
    kind: 'command',
    category: 'viewport',
    adapterMethods: ['requestFullscreen', 'fullscreen'],
    polyfillRequires: [],
    emits: ['fullscreenchange'],
    validate: v => (isOptBool(v) ? valid(v) : invalid('enterFullscreen requires a boolean or undefined')),
  }),

  exitFullscreen: Object.freeze({
    id: 'exitFullscreen',
    aliases: ['exitfullscreen'],
    html5Aliases: ['webkitExitFullscreen'],
    kind: 'command',
    category: 'viewport',
    adapterMethods: ['exitFullscreen', 'fullscreen'],
    polyfillRequires: [],
    emits: ['fullscreenchange'],
    validate: v => (isOptBool(v) ? valid(v) : invalid('exitFullscreen requires a boolean or undefined')),
  }),

  fullscreen: Object.freeze({
    id: 'fullscreen',
    aliases: [],
    html5Aliases: [],
    kind: 'toggle',
    category: 'viewport',
    adapterMethods: ['requestFullscreen', 'exitFullscreen', 'fullscreen'],
    polyfillRequires: [],
    emits: ['fullscreenchange'],
    validate: v => (isOptBool(v) ? valid(v) : invalid('fullscreen requires a boolean or undefined')),
  }),

  load: Object.freeze({
    id: 'load',
    aliases: [],
    html5Aliases: [],
    kind: 'command',
    category: 'source',
    adapterMethods: ['load'],
    polyfillRequires: [],
    emits: ['loadstart'],
    validate: v => {
      if (typeof v === 'string' && v.trim().length > 0) return valid(v);
      if (v && typeof v === 'object' && typeof v.src === 'string' && v.src.trim().length > 0) return valid(v);
      return invalid('load requires a non-empty source string or { src } object');
    },
  }),

  quality: Object.freeze({
    id: 'quality',
    aliases: ['setQuality'],
    html5Aliases: [],
    kind: 'command',
    category: 'tracks',
    adapterMethods: ['setQuality'],
    polyfillRequires: [],
    emits: [],
    validate: v => ((typeof v === 'string' && v.length > 0) || isFiniteNum(v) ? valid(v) : invalid('quality requires a non-empty string or finite number')),
  }),

  getQualities: Object.freeze({
    id: 'getQualities',
    aliases: ['getqualities'],
    html5Aliases: [],
    kind: 'query',
    category: 'tracks',
    adapterMethods: ['getQualities'],
    polyfillRequires: [],
    emits: [],
    validate: () => valid(undefined),
  }),

  subtitle: Object.freeze({
    id: 'subtitle',
    aliases: ['setSubtitle'],
    html5Aliases: [],
    kind: 'command',
    category: 'tracks',
    adapterMethods: ['setSubtitle'],
    polyfillRequires: [],
    emits: [],
    validate: v => (v === null || typeof v === 'boolean' || typeof v === 'string' || isFiniteNum(v) ? valid(v) : invalid('subtitle requires string, number, boolean, or null')),
  }),

  getSubtitles: Object.freeze({
    id: 'getSubtitles',
    aliases: ['getsubtitles'],
    html5Aliases: [],
    kind: 'query',
    category: 'tracks',
    adapterMethods: ['getSubtitles'],
    polyfillRequires: [],
    emits: [],
    validate: () => valid(undefined),
  }),

  shuffle: Object.freeze({
    id: 'shuffle',
    aliases: ['setShuffle'],
    html5Aliases: [],
    kind: 'toggle',
    category: 'playlist',
    adapterMethods: ['setShuffle', 'shuffle'],
    polyfillRequires: [],
    emits: [],
    validate: v => (isOptBool(v) ? valid(v) : invalid('shuffle requires a boolean or undefined')),
  }),

  repeat: Object.freeze({
    id: 'repeat',
    aliases: ['setRepeat'],
    html5Aliases: ['loop'],
    kind: 'command',
    category: 'playlist',
    adapterMethods: ['setRepeat', 'repeat'],
    polyfillRequires: [],
    emits: [],
    validate: v =>
      v === undefined || typeof v === 'boolean' || v === 'off' || v === 'one' || v === 'all' ? valid(v) : invalid("repeat requires boolean or 'off' | 'one' | 'all'"),
  }),

  next: Object.freeze({
    id: 'next',
    aliases: ['nextTrack'],
    html5Aliases: ['nexttrack'],
    kind: 'command',
    category: 'playlist',
    adapterMethods: ['next'],
    polyfillRequires: [],
    emits: [],
    validate: () => valid(undefined),
  }),

  previous: Object.freeze({
    id: 'previous',
    aliases: ['previousTrack'],
    html5Aliases: ['previoustrack'],
    kind: 'command',
    category: 'playlist',
    adapterMethods: ['previous'],
    polyfillRequires: [],
    emits: [],
    validate: () => valid(undefined),
  }),

  swap: Object.freeze({
    id: 'swap',
    aliases: [],
    html5Aliases: [],
    kind: 'command',
    category: 'source',
    adapterMethods: ['swap', 'load'],
    polyfillRequires: [],
    emits: ['provider:swapped'],
    validate: v => {
      if (typeof v === 'string' && v.trim().length > 0) return valid(v);
      if (v && typeof v === 'object' && (typeof v.src === 'string' || typeof v.url === 'string')) return valid(v);
      return invalid('swap requires a non-empty URL string or options object');
    },
  }),
});

const ALIAS_MAP = new Map();
for (const [id, def] of Object.entries(ACTION_REGISTRY)) {
  ALIAS_MAP.set(id.toLowerCase(), id);
  for (const alias of def.aliases) {
    ALIAS_MAP.set(alias.toLowerCase(), id);
  }
  for (const h5 of def.html5Aliases) {
    ALIAS_MAP.set(h5.toLowerCase(), id);
  }
}

/**
 * Resolves any SRemote, HTML5, or legacy action name to its canonical ACTION_REGISTRY ID.
 * Returns null if the action is not registered.
 *
 * @param {string} action
 * @returns {string|null}
 */
export function resolveActionId(action) {
  if (typeof action !== 'string') return null;
  const key = action.trim().toLowerCase();
  return key ? ALIAS_MAP.get(key) || null : null;
}

/**
 * Retrieves the action descriptor for any SRemote or alias action name.
 *
 * @param {string} action
 * @returns {Object|null}
 */
export function getActionDef(action) {
  const id = resolveActionId(action);
  return id ? ACTION_REGISTRY[id] : null;
}
