import { packet } from '@sremote/shared/public';
import { logger } from '../../config.js';

export function startHeartbeat(ctx, { scheduleReap }) {
  const { instances, removeInstance } = ctx.instanceManager;

  const heartbeatInterval = setInterval(() => {
    const now = Date.now();
    const PING_THRESHOLD = 2000;
    const DEAD_TIMEOUT = 30000;
    const isHidden = typeof document !== 'undefined' && document.hidden;

    for (const [id, item] of instances.entries()) {
      if (item.isTopMedia) {
        if (item.mediaElement && !item.mediaElement.isConnected) {
          removeInstance(id, 'dom_removed');
        }
        continue;
      }
      if (item.iframeEl && !item.iframeEl.isConnected) {
        scheduleReap(id);
        continue;
      }
      const elapsed = now - (item.lastSeen || 0);
      if (elapsed > DEAD_TIMEOUT && !isHidden) {
        logger.scope('transport').warn(`Transport instance '${id}' timed out (${elapsed}ms). Terminating...`);
        ctx.terminateInstance(id, 'timeout');
      } else if (elapsed > PING_THRESHOLD) {
        try {
          item.port?.postMessage(packet.control('ping', null, { source: 'parent', instanceId: id }));
        } catch {
          ctx.terminateInstance(id, 'port_error');
        }
      }
    }
  }, 1500);

  const onVisibilityChange = () => {
    if (typeof document === 'undefined' || document.hidden) return;
    const now = Date.now();
    for (const [id, item] of instances.entries()) {
      if (item.isTopMedia) continue;
      item.lastSeen = now;
      try {
        item.port?.postMessage(packet.control('ping', null, { source: 'parent', instanceId: id }));
      } catch {
        ctx.terminateInstance(id, 'port_error');
      }
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return () => {
    clearInterval(heartbeatInterval);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
  };
}
