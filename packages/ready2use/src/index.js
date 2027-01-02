import { createSRemote } from '@sremote/sdk';
import { evaluateCapabilities } from '@sremote/shared/internal';
import { annotateElement, resolveElement } from './core/dom-utils.js';
import { MediaSwapper } from './core/media-swapper.js';
import { getProvider, hasProvider, listProviders, registerProvider } from './core/provider-registry.js';
import { isSupportedMediaUrl, resolveProviderFromUrl, resolveProviderTarget } from './core/url-resolver.js';
import {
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
  providers,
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
} from './providers/index.js';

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

function resolveSRemote(options = {}) {
  if (options.sremote && typeof options.sremote === 'object' && options.sremote.adapters) {
    return options.sremote;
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
    const eventName = String(event || '').toLowerCase();
    const handlers = listeners.get(eventName);
    if (handlers) {
      for (const listener of handlers) {
        try {
          listener(payload);
        } catch {}
      }
    }
    const wildcard = listeners.get('*');
    if (wildcard) {
      for (const listener of wildcard) {
        try {
          listener({ ...payload, event: eventName });
        } catch {}
      }
    }
  };

  if (typeof adapter.emit !== 'function') {
    adapter.emit = emit;
  }
  if (typeof adapter.on !== 'function') {
    adapter.on = (event, listener) => {
      const key = String(event || '').toLowerCase();
      let set = listeners.get(key);
      if (!set) {
        set = new Set();
        listeners.set(key, set);
      }
      set.add(listener);
      return () => listeners.get(key)?.delete(listener);
    };
  }
  if (typeof adapter.off !== 'function') {
    adapter.off = (event, listener) => {
      const key = String(event || '').toLowerCase();
      if (listener) {
        listeners.get(key)?.delete(listener);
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

function normalizeInstantiateOptions(options = {}) {
  if (typeof options === 'string') {
    const trimmed = options.trim();
    return /^(?:https?:\/\/|spotify:)/i.test(trimmed) ? { url: trimmed } : { id: options };
  }
  return { ...options };
}

function registerProviderTarget({ client, adapter, element, resolvedTag }) {
  if (!client) return;
  const registerOptions = resolvedTag ? { tag: resolvedTag } : undefined;
  if (adapter && typeof client.adapters?.register === 'function') {
    client.adapters.register(adapter, registerOptions);
  } else if (!adapter && element && resolvedTag) {
    client.select?.(element)?.tag?.(resolvedTag);
  }
}

async function instantiate(descriptor, options = {}, container = null) {
  const providerName = descriptor?.name || 'custom-provider';
  const parsedOptions = normalizeInstantiateOptions(options);
  const domKey = `${providerName}-${++providerCounter}`;

  const shouldRegister = parsedOptions.register !== false;
  const sremoteClient = shouldRegister ? resolveSRemote(parsedOptions) : null;

  const emitLifecycle = (eventName, payload = {}) => {
    try {
      sremoteClient?.emit?.(eventName, payload);
    } catch {}
  };

  emitLifecycle('provider:loading', { provider: providerName, options: parsedOptions });

  let setupResult;
  const earlyEvents = [];
  try {
    let boundEmit = (eventName, payload) => earlyEvents.push([eventName, payload]);
    const initOptions = container ? { ...parsedOptions, container } : parsedOptions;
    setupResult = await descriptor.setup(initOptions, { domKey, container, options: parsedOptions, emit: (eventName, payload) => boundEmit(eventName, payload) });
    if (setupResult?.adapter) {
      boundEmit = attachEventBus(setupResult.adapter).emit;
    }
  } catch (error) {
    emitLifecycle('provider:error', { provider: providerName, error, diagnostics: { message: error?.message, name: error?.name } });
    throw error;
  }

  const player = setupResult?.player ?? null;
  const element = setupResult?.element ?? setupResult?.iframe ?? null;
  const iframe = setupResult?.iframe ?? (element?.tagName === 'IFRAME' ? element : null);
  const customDestroy = setupResult?.destroy;
  const customLoad = typeof setupResult?.load === 'function' ? setupResult.load : typeof setupResult?.adapter?.load === 'function' ? setupResult.adapter.load : null;
  const adapter = hasAdapterMethods(setupResult?.adapter) ? setupResult.adapter : null;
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

  annotateElement(element, providerName, adapter, parsedOptions.bare);

  const resolvedTag = parsedOptions.tag ?? parsedOptions.name;
  registerProviderTarget({ client: sremoteClient, adapter, element, resolvedTag });

  const isLenient = typeof parsedOptions?.lenient === 'boolean' ? parsedOptions.lenient : Boolean(sremoteClient?.options?.lenient);
  const ownsLocalClient = !parsedOptions._localClient && typeof sremoteClient?.select !== 'function';
  const remoteClient = parsedOptions._localClient || (typeof sremoteClient?.select === 'function' ? sremoteClient : createSRemote({ scanDOM: false, lenient: isLenient }));
  if (remoteClient !== sremoteClient) {
    registerProviderTarget({ client: remoteClient, adapter, element, resolvedTag });
  }

  if (setupResult?.adapter && earlyEvents.length > 0) {
    for (const [eventName, payload] of earlyEvents) {
      setupResult.adapter.emit?.(eventName, payload);
    }
  }

  const mountContext = {
    container,
    currentProvider: descriptor,
    currentResult: null,
    sremoteClient,
    localClient: remoteClient !== sremoteClient ? remoteClient : null,
    load: customLoad,
    commonOptions: parsedOptions,
    mountProvider: (nextContainer, nextDescriptor, nextOptions) => instantiate(nextDescriptor, nextOptions, nextContainer),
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
      if (typeof customDestroy === 'function') {
        customDestroy();
      } else {
        adapter?.destroy?.();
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
  if (!parsedOptions._skipReadyEvent) {
    emitLifecycle('provider:ready', { provider: providerName, target: adapter || element, capabilities, element });
  }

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
  ...providers,
};

export default ready2use;
