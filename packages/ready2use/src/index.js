import { createSRemote } from '@sremote/sdk';
import { evaluateCapabilities } from '@sremote/shared/internal';
import { annotateElement, resolveElement } from './core/dom-utils.js';
import { MediaSwapper } from './core/media-swapper.js';
import { getProvider, hasProvider, listProviders, registerProvider } from './core/provider-registry.js';
import { isSupportedMediaUrl, resolveProviderFromUrl, resolveProviderTarget } from './core/url-resolver.js';
import { apivideo } from './providers/apivideo.js';
import { applemusic } from './providers/applemusic.js';
import { bandcamp } from './providers/bandcamp.js';
import { bilibili } from './providers/bilibili.js';
import { bunnystream } from './providers/bunnystream.js';
import { dailymotion } from './providers/dailymotion.js';
import { facebook } from './providers/facebook.js';
import { gumlet } from './providers/gumlet.js';
import { instagram } from './providers/instagram.js';
import { kick } from './providers/kick.js';
import { kinescope } from './providers/kinescope.js';
import { loom } from './providers/loom.js';
import { mixcloud } from './providers/mixcloud.js';
import { applemusickit } from './providers/musickit.js';
import { mux } from './providers/mux.js';
import { niconico } from './providers/niconico.js';
import { odysee } from './providers/odysee.js';
import { peertube } from './providers/peertube.js';
import { rumble } from './providers/rumble.js';
import { soundcloud } from './providers/soundcloud.js';
import { spotify } from './providers/spotify.js';
import { sproutvideo } from './providers/sproutvideo.js';
import { streamable } from './providers/streamable.js';
import { threads } from './providers/threads.js';
import { tiktok } from './providers/tiktok.js';
import { twitch } from './providers/twitch.js';
import { twitter } from './providers/twitter.js';
import { vdocipher } from './providers/vdocipher.js';
import { vidyard } from './providers/vidyard.js';
import { vimeo } from './providers/vimeo.js';
import { wistia } from './providers/wistia.js';
import { youtube } from './providers/youtube.js';

export {
  apivideo,
  applemusic,
  applemusickit,
  bandcamp,
  bilibili,
  bunnystream,
  dailymotion,
  facebook,
  getProvider,
  gumlet,
  hasProvider,
  instagram,
  isSupportedMediaUrl,
  kick,
  kinescope,
  listProviders,
  loom,
  mixcloud,
  mux,
  niconico,
  odysee,
  peertube,
  registerProvider,
  resolveProviderFromUrl,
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
};

let providerCounter = 0;

function resolveSRemote(opts = {}) {
  if (opts.sremote && typeof opts.sremote === 'object' && opts.sremote.adapters) {
    return opts.sremote;
  }
  if (typeof globalThis !== 'undefined') {
    const symbolClient = globalThis[Symbol.for('__sremote_client__')];
    if (symbolClient) return symbolClient;
    if (globalThis.sremote?.adapters) return globalThis.sremote;
  }
  if (typeof window !== 'undefined' && window.sremote?.adapters) {
    return window.sremote;
  }
  return null;
}

function attachEventBus(adapter) {
  if (!adapter) return { emit: () => {} };
  const listeners = new Map();

  const emit = (event, payload = {}) => {
    const ev = String(event || '').toLowerCase();
    const handlers = listeners.get(ev);
    if (handlers) {
      for (const fn of handlers) {
        try {
          fn(payload);
        } catch {}
      }
    }
    const wildcard = listeners.get('*');
    if (wildcard) {
      for (const fn of wildcard) {
        try {
          fn({ ...payload, event: ev });
        } catch {}
      }
    }
  };

  if (typeof adapter.emit !== 'function') {
    adapter.emit = emit;
  }
  if (typeof adapter.on !== 'function') {
    adapter.on = (ev, fn) => {
      const key = String(ev || '').toLowerCase();
      let set = listeners.get(key);
      if (!set) {
        set = new Set();
        listeners.set(key, set);
      }
      set.add(fn);
      return () => listeners.get(key)?.delete(fn);
    };
  }
  if (typeof adapter.off !== 'function') {
    adapter.off = (ev, fn) => {
      const key = String(ev || '').toLowerCase();
      if (fn) {
        listeners.get(key)?.delete(fn);
      } else {
        listeners.delete(key);
      }
    };
  }

  return { emit };
}

function getAdapterMethodKeys(adapter) {
  if (!adapter || typeof adapter !== 'object') return [];
  return Object.keys(adapter).filter(k => typeof adapter[k] === 'function' && k !== 'on' && k !== 'off' && k !== 'emit');
}

function hasAdapterMethods(adapter) {
  const keys = getAdapterMethodKeys(adapter);
  return keys.length > 0 && !(keys.length === 1 && keys[0] === 'load');
}

async function instantiate(descriptor, options = {}, container = null) {
  const providerName = descriptor?.name || 'custom-provider';
  const opts =
    typeof options === 'string'
      ? /^(?:https?:\/\/|spotify:)/i.test(options.trim())
        ? { url: options.trim() }
        : { id: options }
      : { ...options };
  const domKey = `${providerName}-${++providerCounter}`;

  const shouldRegister = opts.register !== false;
  const sremoteClient = shouldRegister ? resolveSRemote(opts) : null;

  const emitLifecycle = (eventName, payload = {}) => {
    try {
      sremoteClient?.emit?.(eventName, payload);
    } catch {}
  };

  emitLifecycle('provider:loading', { provider: providerName, options: opts });

  let setupRes;
  const earlyEvents = [];
  try {
    let boundEmit = (ev, p) => earlyEvents.push([ev, p]);
    const initOptions = container ? { ...opts, container } : opts;
    setupRes = await descriptor.setup(initOptions, { domKey, container, options: opts, emit: (ev, p) => boundEmit(ev, p) });
    if (setupRes?.adapter) {
      boundEmit = attachEventBus(setupRes.adapter).emit;
      for (const [ev, p] of earlyEvents) {
        boundEmit(ev, p);
      }
    }
  } catch (err) {
    emitLifecycle('provider:error', { provider: providerName, error: err, diagnostics: { message: err?.message, name: err?.name } });
    throw err;
  }

  const player = setupRes?.player ?? null;
  const element = setupRes?.element ?? setupRes?.iframe ?? null;
  const iframe = setupRes?.iframe ?? (element?.tagName === 'IFRAME' ? element : null);
  const customDestroy = setupRes?.destroy;
  const customLoad = typeof setupRes?.load === 'function' ? setupRes.load : typeof setupRes?.adapter?.load === 'function' ? setupRes.adapter.load : null;
  const adapter = hasAdapterMethods(setupRes?.adapter) ? setupRes.adapter : null;
  if (adapter && !adapter.load && customLoad) {
    adapter.load = customLoad;
  }

  if (container && element && element.parentNode !== container) {
    container.appendChild(element);
  }

  const capabilities = adapter ? evaluateCapabilities(adapter) : { hasAdapter: false, hasNative: false, hasMediaSession: false, load: Boolean(customLoad), fullscreen: true };
  if (adapter) {
    adapter.capabilities = capabilities;
  }

  annotateElement(element, providerName, adapter, opts.bare);

  const resolvedTag = opts.tag ?? opts.name;
  const registerOpts = resolvedTag ? { tag: resolvedTag } : undefined;
  if (sremoteClient && adapter && typeof sremoteClient?.adapters?.register === 'function') {
    sremoteClient.adapters.register(adapter, registerOpts);
  } else if (sremoteClient && !adapter && element && resolvedTag) {
    sremoteClient.select?.(element)?.tag?.(resolvedTag);
  }

  const isLenient = typeof opts?.lenient === 'boolean' ? opts.lenient : Boolean(sremoteClient?.options?.lenient);
  const ownsLocalClient = !opts._localClient && typeof sremoteClient?.select !== 'function';
  const remoteClient = opts._localClient || (typeof sremoteClient?.select === 'function' ? sremoteClient : createSRemote({ scanDOM: false, lenient: isLenient }));
  if (remoteClient !== sremoteClient && adapter) {
    remoteClient.adapters.register(adapter, registerOpts);
  } else if (remoteClient !== sremoteClient && !adapter && element && resolvedTag) {
    remoteClient.select?.(element)?.tag?.(resolvedTag);
  }

  const mountContext = {
    container,
    currentProvider: descriptor,
    currentResult: null,
    sremoteClient,
    localClient: remoteClient !== sremoteClient ? remoteClient : null,
    load: customLoad,
    commonOptions: opts,
    mountProvider: (nextContainer, nextDescriptor, nextOpts) => instantiate(nextDescriptor, nextOpts, nextContainer),
  };
  const swapper = new MediaSwapper(mountContext);
  const remote = remoteClient.select(adapter || element, { lenient: isLenient });
  remote.swap = targetUrlOrOptions => swapper.swap(targetUrlOrOptions);

  let isDestroyed = false;
  const destroyInstance = ({ keepLocalClient = false } = {}) => {
    if (isDestroyed) return;
    isDestroyed = true;

    try {
      if (adapter) {
        sremoteClient?.adapters?.unregister?.(adapter);
        if (remoteClient !== sremoteClient) {
          remoteClient.adapters.unregister(adapter);
        }
      }
      if (ownsLocalClient && !keepLocalClient) {
        remoteClient.destroy?.();
      }
    } catch {}

    try {
      adapter?.destroy?.();
    } catch {}

    try {
      if (typeof customDestroy === 'function') {
        customDestroy();
      } else {
        player?.destroy?.();
      }
    } catch {}

    try {
      element?.parentNode?.removeChild(element);
    } catch {}
  };

  const destroy = options => {
    if (mountContext.currentResult && mountContext.currentResult !== result) {
      mountContext.currentResult.destroy(options);
      if (ownsLocalClient && !options?.keepLocalClient) {
        try {
          remoteClient.destroy?.();
        } catch {}
      }
      return;
    }
    return destroyInstance(options);
  };

  const result = { name: providerName, element, iframe, adapter, remote, player, capabilities, destroy, swap: targetUrlOrOptions => swapper.swap(targetUrlOrOptions) };
  mountContext.currentResult = result;
  emitLifecycle('provider:ready', { provider: providerName, target: adapter || element, capabilities, element });

  return result;
}

function resolveDescriptorAndOptions(providerOrUrlOrOptions, options = {}) {
  if (providerOrUrlOrOptions && typeof providerOrUrlOrOptions === 'object' && typeof providerOrUrlOrOptions.setup === 'function') {
    return { descriptor: providerOrUrlOrOptions, targetOptions: { ...options } };
  }

  const { providerName: targetProviderName, options: targetOptions } = resolveProviderTarget(providerOrUrlOrOptions, options);

  const descriptor = getProvider(targetProviderName);
  if (!descriptor) {
    throw new Error(`[SRemote:Ready2Use] Provider '${targetProviderName}' is not registered`);
  }

  return { descriptor, targetOptions };
}

/**
 * Universal media creator: resolves provider/URL, instantiates player without mounting.
 * @param {import('./index.d.ts').ProviderDescriptor|string|Object} providerOrUrlOrOptions
 * @param {Object} [options={}]
 * @returns {Promise<import('./index.d.ts').ProviderCreateResult>}
 */
export async function create(providerOrUrlOrOptions, options = {}) {
  const { descriptor, targetOptions } = resolveDescriptorAndOptions(providerOrUrlOrOptions, options);
  return instantiate(descriptor, targetOptions, null);
}

/**
 * Universal media mounter: resolves provider/URL and mounts player into target container.
 * @param {string|HTMLElement} container
 * @param {import('./index.d.ts').ProviderDescriptor|string|Object} providerOrUrlOrOptions
 * @param {Object} [options={}]
 * @returns {Promise<import('./index.d.ts').ProviderMountResult>}
 */
export async function mount(container, providerOrUrlOrOptions, options = {}) {
  const targetContainer = resolveElement(container);
  if (!targetContainer) {
    throw new Error(`[SRemote:Ready2Use] Target container '${container}' not found in DOM`);
  }
  const { descriptor, targetOptions } = resolveDescriptorAndOptions(providerOrUrlOrOptions, options);
  return instantiate(descriptor, targetOptions, targetContainer);
}

const ready2use = {
  create,
  mount,
  resolveProviderFromUrl,
  isSupportedMediaUrl,
  getProvider,
  registerProvider,
  hasProvider,
  listProviders,
  youtube,
  vimeo,
  soundcloud,
  dailymotion,
  twitch,
  mixcloud,
  spotify,
  tiktok,
  niconico,
  bilibili,
  facebook,
  twitter,
  peertube,
  rumble,
  kick,
  streamable,
  odysee,
  bandcamp,
  instagram,
  threads,
  applemusic,
  applemusickit,
  mux,
  gumlet,
  bunnystream,
  loom,
  wistia,
  vidyard,
  apivideo,
  sproutvideo,
  vdocipher,
  kinescope,
};

export default ready2use;
