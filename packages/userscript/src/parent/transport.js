import { ERROR_CODE, packet } from '@sremote/shared/public';
import { TransportState } from '@sremote/shared/internal';
import { failPendingCommandsForInstance } from './queue.js';
import { createDomLifecycle } from './transport/dom-lifecycle.js';
import { createHandshakeHandler } from './transport/handshake.js';
import { startHeartbeat } from './transport/heartbeat.js';

/**
 * Parent Transport Coordinator (Handshake v5).
 * Orchestrates handshake, MessagePort channel, DOM lifecycle, and heartbeat.
 */
export function createParentTransport({ instanceManager, isHelloInitiated = () => false }) {
  const { instances, removeInstance } = instanceManager;

  function terminateInstance(instanceId, reason = 'disconnected') {
    const item = instances.get(instanceId);
    if (!item) return;
    item.fsm?.transitionTransport?.(TransportState.TERMINATED);
    try {
      item.port?.postMessage(packet.control('disconnect', { reason, instanceId }, instanceId));
    } catch {}
    try {
      item.port?.close();
    } catch {}
    failPendingCommandsForInstance(instanceId, ERROR_CODE.DISCONNECTED, `Instance '${instanceId}' terminated (${reason})`);
    removeInstance(instanceId, reason);
  }

  const handshake = createHandshakeHandler({ instanceManager, isHelloInitiated, terminateInstance });
  const domLifecycle = createDomLifecycle({ instances, isHelloInitiated, terminateInstance, discover: handshake.discover });
  const stopHeartbeat = startHeartbeat({ instances, removeInstance, terminateInstance, scheduleReap: domLifecycle.scheduleReap });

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
