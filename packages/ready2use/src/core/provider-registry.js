/**
 * Central Provider Registry for SRemote Ready2Use
 * Provides synchronous, bundler-safe resolution of all supported media providers,
 * while allowing runtime registration of custom providers.
 */

import { providers } from '../providers/index.js';

const {
  apivideo,
  applemusic,
  applemusickit,
  bandcamp,
  bilibili,
  bunnystream,
  dailymotion,
  facebook,
  gumlet,
  instagram,
  kick,
  kinescope,
  loom,
  mixcloud,
  mux,
  niconico,
  odysee,
  peertube,
  rumble,
  soundcloud,
  spotify,
  sproutvideo,
  streamable,
  threads,
  tiktok,
  twitch,
  twitter,
  vdocipher,
  vidyard,
  vimeo,
  wistia,
  youtube,
} = providers;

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
