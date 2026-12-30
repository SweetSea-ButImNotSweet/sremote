import { ERROR_CODE, packet } from '@sremote/shared/public';
import { failPendingCommandsForInstance } from './queue.js';
import { createDomLifecycle } from './transport/dom-lifecycle.js';
import { createHandshakeHandler } from './transport/handshake.js';
import { startHeartbeat } from './transport/heartbeat.js';

const TRANSPORT_STATE = Object.freeze({ DISCONNECTED: 'DISCONNECTED', CONNECTING: 'CONNECTING', CONNECTED: 'CONNECTED', TERMINATED: 'TERMINATED' });

/**
 * Parent Transport Coordinator (Handshake v5).
 * Orchestrates handshake, MessagePort channel, DOM lifecycle, and heartbeat.
 */
export function createParentTransport({ instanceManager, isHelloInitiated = () => false, onMediaStateChange = () => {}, onBridgeMessage = () => {} }) {
  const { instances, removeInstance } = instanceManager;
  const handshakeConfig = { css: null, treatAlmostEndAsEnd: null };

  const ctx = {
    TRANSPORT_STATE,
    instanceManager,
    isHelloInitiated,
    onMediaStateChange,
    onBridgeMessage,
    handshakeConfig,
    portToInstanceMap: new WeakMap(),
    sourceWindowToInstanceMap: new WeakMap(),
    blacklistedIframes: new WeakSet(),
    blacklistedSources: new WeakSet(),
    pendingSynQueue: new Map(),
    terminateInstance: null,
  };

  let domLifecycle = null;

  function terminateInstance(instanceId, reason = 'disconnected') {
    const item = instances.get(instanceId);
    if (!item) return;
    item.transportState = TRANSPORT_STATE.TERMINATED;
    try {
      item.port?.postMessage(packet.control('disconnect', { reason, instanceId }, instanceId));
    } catch {}
    try {
      item.port?.close();
    } catch {}
    failPendingCommandsForInstance(instanceId, ERROR_CODE.DISCONNECTED, `Instance '${instanceId}' terminated (${reason})`);
    removeInstance(instanceId, reason);
  }

  ctx.terminateInstance = terminateInstance;

  const handshake = createHandshakeHandler(ctx);
  domLifecycle = createDomLifecycle(ctx, { discover: handshake.discover });
  const stopHeartbeat = startHeartbeat(ctx, { scheduleReap: domLifecycle.scheduleReap });

  function updateHandshakeConfig(cfg = {}) {
    if (typeof cfg.css === 'string' || cfg.css === null) handshakeConfig.css = cfg.css;
    if (typeof cfg.treatAlmostEndAsEnd === 'boolean' || cfg.treatAlmostEndAsEnd === null) handshakeConfig.treatAlmostEndAsEnd = cfg.treatAlmostEndAsEnd;
  }

  function getHandshakeConfig() {
    return { ...handshakeConfig };
  }

  return {
    updateHandshakeConfig,
    getHandshakeConfig,
    discover: handshake.discover,
    flushPendingSyns: handshake.flushPendingSyns,
    terminateInstance,
    destroy: () => {
      handshake.destroy();
      stopHeartbeat();
      domLifecycle.destroy();
      ctx.pendingSynQueue.clear();
    },
  };
}
