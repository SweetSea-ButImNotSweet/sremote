/**
 * In-Place Media Swapper for SRemote Ready2Use
 * Coordinates seamless media replacement on a mount point,
 * reusing native APIs when on the same platform, or hot-swapping DOM nodes
 * across platforms.
 */

import { getProvider } from './provider-registry.js';
import { resolveProviderTarget } from './url-resolver.js';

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
    const { container, sremoteClient, localClient, commonOptions = {} } = mountContext;

    try {
      const { providerName: targetProviderName, options: targetOptions } = resolveProviderTarget(targetUrlOrOptions, {}, mountContext.currentProvider?.name || null);

      if (!targetProviderName) {
        throw new Error('[SRemote:Ready2Use] Target provider or URL is required for swap()');
      }

      const currentProvider = mountContext.currentProvider;
      const currentResult = mountContext.currentResult;
      const isSamePlatform = currentProvider?.name === targetProviderName;

      // Strategy 1: Native In-Place Loading
      const loadOwner = mountContext.load ? mountContext : currentResult?.load ? currentResult : currentResult?.adapter?.load ? currentResult.adapter : null;
      const loadFn = loadOwner?.load;
      if (isSamePlatform && typeof loadFn === 'function') {
        const source = targetOptions.videoId || targetOptions.trackUrl || targetOptions.url || targetOptions.id || targetOptions;
        await loadFn.call(loadOwner, source, targetOptions);

        const payload = {
          provider: targetProviderName,
          options: targetOptions,
          inPlace: true,
          target: currentResult?.adapter || currentResult?.element,
          element: currentResult?.element,
          capabilities: currentResult?.capabilities,
        };
        sremoteClient?.emit?.('provider:swapped', payload);
        currentResult.adapter?.emit?.('provider:swapped', payload);
        return currentResult;
      }

      // Strategy 2: Hot DOM Swapping
      sremoteClient?.emit?.('provider:loading', { provider: targetProviderName, options: targetOptions, swap: true });

      try {
        if (typeof currentResult?.destroy === 'function') {
          currentResult.destroy({ keepLocalClient: true });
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
        container,
        ...(sremoteClient ? { sremote: sremoteClient } : {}),
        ...(localClient ? { _localClient: localClient } : {}),
      };

      const newResult = await mountContext.mountProvider(container, nextProvider, mergedOptions);

      mountContext.currentProvider = nextProvider;
      mountContext.currentResult = newResult;
      mountContext.load = newResult.adapter?.load || newResult.load || null;

      const payload = {
        provider: targetProviderName,
        options: targetOptions,
        inPlace: false,
        target: newResult?.adapter || newResult?.element,
        element: newResult?.element,
        capabilities: newResult?.capabilities,
      };
      sremoteClient?.emit?.('provider:ready', {
        provider: targetProviderName,
        target: newResult?.adapter || newResult?.element,
        capabilities: newResult.capabilities,
        element: newResult.element,
        swap: true,
      });
      sremoteClient?.emit?.('provider:swapped', payload);
      newResult.adapter?.emit?.('provider:swapped', payload);

      return newResult;
    } finally {
      isSwapping = false;
    }
  };
}
