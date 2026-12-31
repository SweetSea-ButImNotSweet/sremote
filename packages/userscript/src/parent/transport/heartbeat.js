import { CONTROL_ACTIONS, DEFAULT_TIMEOUTS, packet } from '@sremote/shared/public';
import { logger } from '../../core/config.js';

export function startHeartbeat({ instances, onTopMediaRemoved, onIframeDetached, onInstanceDead }) {
  const heartbeatInterval = setInterval(() => {
    if (instances.size === 0) return;

    const now = Date.now();
    const isHidden = typeof document !== 'undefined' && document.hidden;

    for (const [id, item] of instances.entries()) {
      if (item.isTopMedia) {
        if (item.mediaElement && !item.mediaElement.isConnected) {
          onTopMediaRemoved(id);
        }
        continue;
      }
      if (item.iframeEl && !item.iframeEl.isConnected) {
        onIframeDetached(id);
        continue;
      }
      const elapsed = now - (item.lastSeen || 0);
      if (elapsed > DEFAULT_TIMEOUTS.deadTimeoutMs && !isHidden) {
        logger.scope('transport').warn(`Transport instance '${id}' timed out (${elapsed}ms). Terminating...`);
        onInstanceDead(id, 'timeout');
      } else if (elapsed > DEFAULT_TIMEOUTS.pingThresholdMs) {
        const wireId = item.channelToken || (typeof id === 'string' ? id : null);
        try {
          item.port?.postMessage(packet.control(CONTROL_ACTIONS.PING, null, wireId));
        } catch {
          onInstanceDead(id, 'port_error');
        }
      }
    }
  }, DEFAULT_TIMEOUTS.heartbeatIntervalMs);

  const onVisibilityChange = () => {
    if (typeof document === 'undefined' || document.hidden || instances.size === 0) return;
    const now = Date.now();
    for (const [id, item] of instances.entries()) {
      if (item.isTopMedia) continue;
      item.lastSeen = now;
      const wireId = item.channelToken || (typeof id === 'string' ? id : null);
      try {
        item.port?.postMessage(packet.control(CONTROL_ACTIONS.PING, null, wireId));
      } catch {
        onInstanceDead(id, 'port_error');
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
