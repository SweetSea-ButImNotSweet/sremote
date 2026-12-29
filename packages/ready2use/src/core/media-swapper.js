/**
 * In-Place Media Swapper for SRemote Ready2Use
 * Coordinates seamless media replacement on a mount point,
 * reusing native APIs when on the same platform, or hot-swapping DOM nodes
 * across platforms while preserving instance ID and remote references.
 */

import { getProvider } from './provider-registry.js';
import { resolveProviderFromUrl } from './url-resolver.js';

/**
 * Creates an in-place media swapper bound to an active mount instance.
 *
 * @param {Object} mountContext
 * @returns {(targetUrlOrOptions: string | Object) => Promise<Object>}
 */
export function createSwapper(mountContext) {
  let isSwapping = false;

  return async function swap(targetUrlOrOptions) {
    if (isSwapping) {
      throw new Error('[SRemote:Ready2Use] A media swap is already in progress');
    }

    isSwapping = true;
    const { container, sremoteClient, localClient, instanceId, commonOptions = {} } = mountContext;

    try {
      let targetProviderName = null;
      let targetOptions = {};

      if (typeof targetUrlOrOptions === 'string') {
        const resolved = resolveProviderFromUrl(targetUrlOrOptions);
        if (!resolved) {
          throw new Error(`[SRemote:Ready2Use] Could not resolve provider from URL: '${targetUrlOrOptions}'`);
        }
        targetProviderName = resolved.providerName;
        targetOptions = resolved.options;
      } else if (targetUrlOrOptions && typeof targetUrlOrOptions === 'object') {
        if (targetUrlOrOptions.url) {
          const resolved = resolveProviderFromUrl(targetUrlOrOptions.url, targetUrlOrOptions);
          if (resolved) {
            targetProviderName = resolved.providerName;
            targetOptions = resolved.options;
          }
        }
        if (!targetProviderName) {
          targetProviderName = targetUrlOrOptions.provider || mountContext.currentProvider?.name;
          targetOptions = { ...targetUrlOrOptions };
        }
      }

      if (!targetProviderName) {
        throw new Error('[SRemote:Ready2Use] Target provider or URL is required for swap()');
      }

      const currentProvider = mountContext.currentProvider;
      const currentResult = mountContext.currentResult;
      const isSamePlatform = currentProvider && currentProvider.name === targetProviderName;

      // Strategy 1: Native In-Place Loading
      const loadFn = mountContext.load || currentResult?.load || currentResult?.adapter?.load;
      if (isSamePlatform && typeof loadFn === 'function') {
        const source = targetOptions.videoId || targetOptions.trackUrl || targetOptions.url || targetOptions.id || targetOptions;
        await loadFn(source, targetOptions);

        const payload = { instanceId, provider: targetProviderName, options: targetOptions, inPlace: true };
        sremoteClient?.emit?.('provider:swapped', payload);
        currentResult.adapter?.emit?.('provider:swapped', payload);
        return currentResult;
      }

      // Strategy 2: Hot DOM Swapping
      sremoteClient?.emit?.('provider:loading', { provider: targetProviderName, instanceId, options: targetOptions, swap: true });

      try {
        if (typeof currentResult?.destroy === 'function') {
          currentResult.destroy();
        }
      } catch {}

      if (container) {
        container.innerHTML = '';
      }

      const nextProvider = getProvider(targetProviderName);
      if (!nextProvider) {
        throw new Error(`[SRemote:Ready2Use] Provider '${targetProviderName}' is not registered`);
      }

      const mergedOptions = {
        ...commonOptions,
        ...targetOptions,
        instanceId,
        container,
        ...(sremoteClient ? { sremote: sremoteClient } : {}),
        ...(localClient ? { _localClient: localClient } : {}),
      };

      const newResult = await mountContext.mountProvider(container, nextProvider, mergedOptions);

      mountContext.currentProvider = nextProvider;
      mountContext.currentResult = newResult;
      mountContext.load = newResult.adapter?.load || newResult.load || null;

      const payload = { instanceId, provider: targetProviderName, options: targetOptions, inPlace: false };
      sremoteClient?.emit?.('provider:ready', { provider: targetProviderName, instanceId, capabilities: newResult.capabilities, element: newResult.element, swap: true });
      sremoteClient?.emit?.('provider:swapped', payload);
      newResult.adapter?.emit?.('provider:swapped', payload);

      return newResult;
    } finally {
      isSwapping = false;
    }
  };
}
