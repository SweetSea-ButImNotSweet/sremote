/**
 * Central Provider Registry for SRemote Ready2Use
 * Provides synchronous, bundler-safe resolution of all supported media providers,
 * while allowing runtime registration of custom providers.
 */

import { apivideo } from '../providers/apivideo.js';
import { applemusic } from '../providers/applemusic.js';
import { bandcamp } from '../providers/bandcamp.js';
import { bilibili } from '../providers/bilibili.js';
import { bunnystream } from '../providers/bunnystream.js';
import { dailymotion } from '../providers/dailymotion.js';
import { facebook } from '../providers/facebook.js';
import { gumlet } from '../providers/gumlet.js';
import { instagram } from '../providers/instagram.js';
import { kick } from '../providers/kick.js';
import { kinescope } from '../providers/kinescope.js';
import { loom } from '../providers/loom.js';
import { mixcloud } from '../providers/mixcloud.js';
import { applemusickit } from '../providers/musickit.js';
import { mux } from '../providers/mux.js';
import { niconico } from '../providers/niconico.js';
import { odysee } from '../providers/odysee.js';
import { peertube } from '../providers/peertube.js';
import { rumble } from '../providers/rumble.js';
import { soundcloud } from '../providers/soundcloud.js';
import { spotify } from '../providers/spotify.js';
import { sproutvideo } from '../providers/sproutvideo.js';
import { streamable } from '../providers/streamable.js';
import { threads } from '../providers/threads.js';
import { tiktok } from '../providers/tiktok.js';
import { twitch } from '../providers/twitch.js';
import { twitter } from '../providers/twitter.js';
import { vdocipher } from '../providers/vdocipher.js';
import { vidyard } from '../providers/vidyard.js';
import { vimeo } from '../providers/vimeo.js';
import { wistia } from '../providers/wistia.js';
import { youtube } from '../providers/youtube.js';

const registry = new Map([
  ['youtube', youtube],
  ['bilibili', bilibili],
  ['niconico', niconico],
  ['soundcloud', soundcloud],
  ['spotify', spotify],
  ['vimeo', vimeo],
  ['dailymotion', dailymotion],
  ['twitch', twitch],
  ['mixcloud', mixcloud],
  ['tiktok', tiktok],
  ['facebook', facebook],
  ['twitter', twitter],
  ['peertube', peertube],
  ['rumble', rumble],
  ['kick', kick],
  ['streamable', streamable],
  ['odysee', odysee],
  ['bandcamp', bandcamp],
  ['instagram', instagram],
  ['threads', threads],
  ['applemusic', applemusic],
  ['musickit', applemusickit],
  ['applemusickit', applemusickit],
  ['mux', mux],
  ['gumlet', gumlet],
  ['bunnystream', bunnystream],
  ['bunny', bunnystream],
  ['loom', loom],
  ['wistia', wistia],
  ['vidyard', vidyard],
  ['apivideo', apivideo],
  ['api.video', apivideo],
  ['sproutvideo', sproutvideo],
  ['vdocipher', vdocipher],
  ['kinescope', kinescope],
]);

/**
 * Retrieves a provider descriptor by platform name.
 * @param {string} name - Platform name (e.g. 'youtube', 'soundcloud')
 * @returns {import('../index.d.ts').ProviderDescriptor | null}
 */
export function getProvider(name) {
  if (!name || typeof name !== 'string') return null;
  return registry.get(name.toLowerCase().trim()) || null;
}

/**
 * Checks if a provider is registered for the platform name.
 * @param {string} name
 * @returns {boolean}
 */
export function hasProvider(name) {
  if (!name || typeof name !== 'string') return false;
  return registry.has(name.toLowerCase().trim());
}

/**
 * Registers a new provider or overrides an existing provider.
 * Accepts `registerProvider(name, descriptor)` or `registerProvider(descriptor)` (using `descriptor.name`).
 * @param {string|import('../index.d.ts').ProviderDescriptor} nameOrDescriptor
 * @param {import('../index.d.ts').ProviderDescriptor} [maybeDescriptor]
 */
export function registerProvider(nameOrDescriptor, maybeDescriptor) {
  let name;
  let descriptor;

  if (typeof nameOrDescriptor === 'string') {
    name = nameOrDescriptor;
    descriptor = maybeDescriptor;
  } else if (nameOrDescriptor && typeof nameOrDescriptor === 'object') {
    descriptor = nameOrDescriptor;
    name = descriptor.name;
  }

  if (!name || typeof name !== 'string') {
    throw new Error('[SRemote:Ready2Use] Provider name must be a non-empty string');
  }
  if (!descriptor || typeof descriptor !== 'object' || typeof descriptor.setup !== 'function') {
    throw new Error('[SRemote:Ready2Use] Provider must be a plain object { name, setup }');
  }
  registry.set(name.toLowerCase().trim(), descriptor);
}

/**
 * Returns a list of all registered provider platform names.
 * @returns {string[]}
 */
export function listProviders() {
  return Array.from(registry.keys());
}
