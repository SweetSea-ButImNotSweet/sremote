import { logger } from '../../config.js';

export function createDomLifecycle(ctx, { discover }) {
  const { instances } = ctx.instanceManager;
  const GRACE_PERIOD_MS = 300;
  const pendingReapTimers = new Map();
  let scanDebounceTimer = null;

  function scheduleReap(targetKey) {
    if (!targetKey || !instances.has(targetKey)) return;
    if (pendingReapTimers.has(targetKey)) clearTimeout(pendingReapTimers.get(targetKey));
    const timer = setTimeout(() => {
      pendingReapTimers.delete(targetKey);
      const inst = instances.get(targetKey);
      if (inst?.iframeEl && !inst.iframeEl.isConnected) {
        logger.scope('lifecycle').log('Iframe confirmed removed after grace period');
        ctx.terminateInstance(targetKey, 'dom_removed');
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

  const observer = new MutationObserver(mutations => {
    let hasNewIframe = false;

    for (const m of mutations) {
      for (let i = 0; i < m.addedNodes.length; i++) {
        const node = m.addedNodes[i];
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'IFRAME') {
          hasNewIframe = true;
          if (instances.has(node)) cancelReap(node);
        } else if (node.querySelectorAll) {
          const subIframes = node.querySelectorAll('iframe');
          if (subIframes.length > 0) {
            hasNewIframe = true;
            for (let j = 0; j < subIframes.length; j++) {
              if (instances.has(subIframes[j])) cancelReap(subIframes[j]);
            }
          }
        }
      }

      for (let i = 0; i < m.removedNodes.length; i++) {
        const node = m.removedNodes[i];
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'IFRAME') {
          if (instances.has(node)) scheduleReap(node);
        } else if (node.querySelectorAll) {
          const subIframes = node.querySelectorAll('iframe');
          for (let j = 0; j < subIframes.length; j++) {
            if (instances.has(subIframes[j])) scheduleReap(subIframes[j]);
          }
        }
      }
    }

    if (hasNewIframe && ctx.isHelloInitiated()) {
      if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
      scanDebounceTimer = setTimeout(() => {
        logger.scope('lifecycle').log('New iframe detected in DOM. Auto-scanning with discover...');
        discover();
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
