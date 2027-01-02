import { CONTROL_ACTIONS, ERROR_CODE, packet } from '@sremote/shared/public';
import { TransportState } from '@sremote/shared/internal';
import { failPendingCommandsForInstance } from '../queue.js';
import { createDomLifecycle } from './dom-lifecycle.js';
import { createHandshakeHandler } from './handshake.js';
import { startHeartbeat } from './heartbeat.js';

/**
 * Parent Transport Coordinator (Handshake v5).
 * Orchestrates handshake, MessagePort channel, DOM lifecycle, and heartbeat.
 */
export function createParentTransport({ instanceManager, isHelloInitiated = () => false }) {
  const { instances } = instanceManager;

  function terminateInstance(instanceId, reason = 'disconnected') {
    const item = instances.get(instanceId);
    if (!item) return;
    item.fsm?.transitionTransport?.(TransportState.TERMINATED);
    const wireId = item.channelToken || (typeof instanceId === 'string' ? instanceId : null);
    try {
      item.port?.postMessage(packet.control(CONTROL_ACTIONS.DISCONNECT, { reason, instanceId: wireId }, wireId));
    } catch {}
    try {
      item.port?.close();
    } catch {}
    failPendingCommandsForInstance(instanceId, ERROR_CODE.DISCONNECTED, `Instance '${instanceId}' terminated (${reason})`);
    instanceManager.removeInstance(instanceId, reason);
  }

  const handshake = createHandshakeHandler({ instanceManager, isHelloInitiated, terminateInstance });
  const domLifecycle = createDomLifecycle({
    isTracked: key => instances.has(key),
    hasTracked: () => instances.size > 0,
    shouldDiscover: isHelloInitiated,
    onDetached: key => terminateInstance(key, 'dom_removed'),
    onDiscover: handshake.discover,
  });
  const stopHeartbeat = startHeartbeat({
    instances,
    onTopMediaRemoved: id => instanceManager.removeInstance(id, 'dom_removed'),
    onIframeDetached: domLifecycle.scheduleReap,
    onInstanceDead: terminateInstance,
  });

  return {
    discover: handshake.discover,
    flushPendingSyns: handshake.flushPendingSyns,
    terminateInstance,
    destroy: () => {
      handshake.destroy();
      stopHeartbeat();
      domLifecycle.destroy();
    },
  };
}
