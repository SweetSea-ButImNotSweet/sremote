import { logger } from '../../config.js';

export function createDomLifecycle(ctx, { discover }) {
  const { instances, iframeToAssignedIdMap } = ctx.instanceManager;
  const GRACE_PERIOD_MS = 300;
  const pendingReapTimers = new Map();
  let scanDebounceTimer = null;

  function scheduleReap(assignedId) {
    if (!assignedId || !instances.has(assignedId)) return;
    if (pendingReapTimers.has(assignedId)) clearTimeout(pendingReapTimers.get(assignedId));
    const timer = setTimeout(() => {
      pendingReapTimers.delete(assignedId);
      const inst = instances.get(assignedId);
      if (inst?.iframeEl && !inst.iframeEl.isConnected) {
        logger.scope('lifecycle').log(`Iframe confirmed removed after grace period: ${assignedId}`);
        ctx.terminateInstance(assignedId, 'dom_removed');
      }
    }, GRACE_PERIOD_MS);
    pendingReapTimers.set(assignedId, timer);
  }

  function cancelReap(assignedId) {
    if (pendingReapTimers.has(assignedId)) {
      clearTimeout(pendingReapTimers.get(assignedId));
      pendingReapTimers.delete(assignedId);
      logger.scope('lifecycle').log(`Iframe re-attached within grace period: ${assignedId}. Preserving connection.`);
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
          const assignedId = iframeToAssignedIdMap.get(node) || node.getAttribute?.('data-sremote-id');
          if (assignedId) cancelReap(assignedId);
        } else if (node.querySelectorAll) {
          const subIframes = node.querySelectorAll('iframe');
          if (subIframes.length > 0) {
            hasNewIframe = true;
            for (let j = 0; j < subIframes.length; j++) {
              const assignedId = iframeToAssignedIdMap.get(subIframes[j]) || subIframes[j].getAttribute?.('data-sremote-id');
              if (assignedId) cancelReap(assignedId);
            }
          }
        }
      }

      for (let i = 0; i < m.removedNodes.length; i++) {
        const node = m.removedNodes[i];
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'IFRAME') {
          const assignedId = iframeToAssignedIdMap.get(node) || node.getAttribute?.('data-sremote-id');
          if (assignedId && instances.has(assignedId)) scheduleReap(assignedId);
        } else if (node.querySelectorAll) {
          const subIframes = node.querySelectorAll('iframe');
          for (let j = 0; j < subIframes.length; j++) {
            const subIfr = subIframes[j];
            const assignedId = iframeToAssignedIdMap.get(subIfr) || subIfr.getAttribute?.('data-sremote-id');
            if (assignedId && instances.has(assignedId)) scheduleReap(assignedId);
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
    cancelReap,
    destroy: () => {
      if (scanDebounceTimer) clearTimeout(scanDebounceTimer);
      observer.disconnect();
      for (const t of pendingReapTimers.values()) clearTimeout(t);
      pendingReapTimers.clear();
    },
  };
}
