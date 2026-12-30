import { CONTROL_ACTIONS, DEFAULT_TIMEOUTS, packet } from '@sremote/shared/public';
import { logger } from '../../config.js';

export function startHeartbeat(ctx, { scheduleReap }) {
  const { instances, removeInstance } = ctx.instanceManager;

  const heartbeatInterval = setInterval(() => {
    const now = Date.now();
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
      if (elapsed > DEFAULT_TIMEOUTS.deadTimeoutMs && !isHidden) {
        logger.scope('transport').warn(`Transport instance '${id}' timed out (${elapsed}ms). Terminating...`);
        ctx.terminateInstance(id, 'timeout');
      } else if (elapsed > DEFAULT_TIMEOUTS.pingThresholdMs) {
        try {
          item.port?.postMessage(packet.control(CONTROL_ACTIONS.PING, null, id));
        } catch {
          ctx.terminateInstance(id, 'port_error');
        }
      }
    }
  }, DEFAULT_TIMEOUTS.heartbeatIntervalMs);

  const onVisibilityChange = () => {
    if (typeof document === 'undefined' || document.hidden) return;
    const now = Date.now();
    for (const [id, item] of instances.entries()) {
      if (item.isTopMedia) continue;
      item.lastSeen = now;
      try {
        item.port?.postMessage(packet.control(CONTROL_ACTIONS.PING, null, id));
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
