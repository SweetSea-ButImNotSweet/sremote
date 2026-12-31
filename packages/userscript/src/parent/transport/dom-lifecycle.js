import { logger } from '../../core/config.js';

export function createDomLifecycle({ isTracked, hasTracked, shouldDiscover, onDetached, onDiscover }) {
  const GRACE_PERIOD_MS = 300;
  const pendingReapTimers = new Map();
  let scanDebounceTimer = null;

  function scheduleReap(targetKey) {
    if (!targetKey || !isTracked(targetKey)) return;
    if (pendingReapTimers.has(targetKey)) clearTimeout(pendingReapTimers.get(targetKey));
    const timer = setTimeout(() => {
      pendingReapTimers.delete(targetKey);
      if (isTracked(targetKey) && !targetKey.isConnected) {
        logger.scope('lifecycle').log('Iframe confirmed removed after grace period');
        onDetached(targetKey);
      }
    }, GRACE_PERIOD_MS);
    pendingReapTimers.set(targetKey, timer);
  }

  function cancelReap(targetKey) {
    if (pendingReapTimers.has(targetKey)) {
      clearTimeout(pendingReapTimers.get(targetKey));
      pendingReapTimers.delete(targetKey);
      logger.scope('lifecycle').log('Iframe re-attached within grace period. Preserving connection.');
    }
  }

  function scanNodeForIframes(node, onIframe) {
    if (node.nodeType !== 1) return false;
    if (node.tagName === 'IFRAME') {
      onIframe(node);
      return true;
    }
    if (!node.querySelectorAll) return false;
    const subIframes = node.querySelectorAll('iframe');
    for (let i = 0; i < subIframes.length; i++) {
      onIframe(subIframes[i]);
    }
    return subIframes.length > 0;
  }

  const observer = new MutationObserver(mutations => {
    const canDiscover = shouldDiscover();
    const trackingAny = hasTracked();
    if (!canDiscover && !trackingAny) return;

    let hasNewIframe = false;

    for (const mutation of mutations) {
      if (canDiscover || trackingAny) {
        for (let i = 0; i < mutation.addedNodes.length; i++) {
          const found = scanNodeForIframes(mutation.addedNodes[i], iframeEl => {
            if (isTracked(iframeEl)) cancelReap(iframeEl);
          });
          if (found) hasNewIframe = true;
        }
      }

      if (trackingAny) {
        for (let i = 0; i < mutation.removedNodes.length; i++) {
          scanNodeForIframes(mutation.removedNodes[i], iframeEl => {
            if (isTracked(iframeEl)) scheduleReap(iframeEl);
          });
        }
      }
    }

    if (hasNewIframe && canDiscover) {
      if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
      scanDebounceTimer = setTimeout(() => {
        logger.scope('lifecycle').log('New iframe detected in DOM. Auto-scanning with discover...');
        onDiscover();
      }, 50);
    }
  });

  const mountTarget = document.documentElement || document;
  if (mountTarget) {
    try {
      observer.observe(mountTarget, { childList: true, subtree: true });
    } catch {}
  }

  return {
    scheduleReap,
    destroy: () => {
      if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
      observer.disconnect();
      for (const t of pendingReapTimers.values()) clearTimeout(t);
      pendingReapTimers.clear();
    },
  };
}
