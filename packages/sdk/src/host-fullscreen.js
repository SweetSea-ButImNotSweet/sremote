import { dom, normalizeTarget } from '@sremote/shared/internal';
import { ok } from '@sremote/shared/public';

/**
 * Resolves a connected `<iframe>` element for the given target or latest active instance.
 */
export function getIframeElement({ instanceManager, target = null }) {
  if (typeof document === 'undefined') return null;
  if (target && typeof target === 'object' && target.nodeType === 1 && target.tagName === 'IFRAME') {
    return target.isConnected ? target : null;
  }

  const resolvedKey = target ? instanceManager.resolve(target) : instanceManager.getLatestActiveKey?.();
  if (!resolvedKey) return null;

  const entry = instanceManager.instances.get(resolvedKey);
  const element = entry?.element || entry?.iframeEl;
  return element?.isConnected && element.tagName === 'IFRAME' ? element : null;
}

/**
 * Resolves the host DOM element that should receive `requestFullscreen` on the parent page.
 */
function resolveHostFullscreenElement({ instanceManager, adapterDriver, targetOrId = null }) {
  if (typeof document === 'undefined') return null;
  if (targetOrId && typeof targetOrId === 'object' && targetOrId.nodeType === 1) {
    return targetOrId;
  }

  if (typeof targetOrId === 'string') {
    const iframe = getIframeElement({ instanceManager, target: targetOrId });
    if (iframe) return iframe;

    const adapter = adapterDriver?.get?.(targetOrId);
    if (adapter?.iframe || adapter?.element) return adapter.iframe || adapter.element;

    const descriptor = normalizeTarget(targetOrId);
    if (descriptor.element) return descriptor.element;
  }

  const defaultIframe = getIframeElement({ instanceManager, target: null });
  if (defaultIframe) return defaultIframe;

  const defaultAdapter = adapterDriver?.get?.();
  return defaultAdapter?.iframe || defaultAdapter?.element || null;
}

/**
 * Attempts parent-page fullscreen entry or exit before falling back to driver execution.
 */
export async function tryHostFullscreen({ shouldEnter, targetOrId = null, instanceManager, adapterDriver, logger }) {
  if (shouldEnter) {
    const hostElement = resolveHostFullscreenElement({ instanceManager, adapterDriver, targetOrId });
    if (!hostElement) return null;
    try {
      if (await dom.requestFullscreen(hostElement)) {
        return ok(true, { action: 'enterFullscreen', source: 'parent-dom' });
      }
    } catch (error) {
      logger?.debug?.('Parent requestFullscreen failed, falling back to driver:', error);
    }
    return null;
  }

  try {
    if (await dom.exitFullscreen()) {
      return ok(true, { action: 'exitFullscreen', source: 'parent-dom' });
    }
  } catch {}
  return null;
}

/**
 * Checks whether the host element or resolved media state is currently fullscreen.
 */
export function isHostFullscreen({ targetOrId = null, baseState = undefined, instanceManager, adapterDriver, resolveDriverState }) {
  if (dom.getFullscreenElement()) {
    const hostElement = resolveHostFullscreenElement({ instanceManager, adapterDriver, targetOrId });
    if (dom.isElementFullscreen(hostElement) || !targetOrId) {
      return true;
    }
  }
  const resolvedState = baseState !== undefined ? baseState : resolveDriverState();
  return Boolean(resolvedState?.fullscreen);
}
