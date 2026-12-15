import { NS } from '../const.js';
import { logger } from '../config.js';
import { getVideoState, getIframeCapabilities } from './controller.js';
import { IFRAME_TRANSPORT_STATE } from './transport.js';
import { actions, packet, PACKET_TYPE, ERROR_CODE, ok, fail, isHandshakePacket, HANDSHAKE_STEPS } from '@sremote/shared';

/**
 * Creates the unified message dispatcher for both MessagePort and Window fallback channels.
 */
export function createIframeDispatcher(options) {
  const {
    ctx,
    instanceIdGetter = ctx ? () => ctx.instanceId : options.instanceIdGetter,
    resolver = ctx?.resolver || options.resolver,
    rpcRegistry = ctx?.rpcRegistry || options.rpcRegistry,
    executeControl = ctx?.executeControl || options.executeControl,
    emitToParent = ctx?.emitToParent || options.emitToParent,
    handshake = options.handshake,
  } = options;

  async function handleIncomingControl(action, value, cmdId = null) {
    const res = await executeControl(action, value, false, { cmdId });
    if (!res?.ok) {
      if (res?.error?.code === ERROR_CODE.NO_MEDIA_FOUND) {
        logger.warn(`[sremote] Command '${action}' failed: No media element or MediaSession handler found in frame.`);
        emitToParent('noMedia', { action, reason: ERROR_CODE.NO_MEDIA_FOUND, message: res.error.message });
      } else if (res?.autoplayBlocked) {
        emitToParent('autoplay:blocked', {
          error: res.error?.code || ERROR_CODE.NOT_ALLOWED_ERROR,
          message: res.error?.message || 'Autoplay blocked by browser policy',
          state: getVideoState(null, resolver.getActiveMedia(), resolver.resolveActiveMedia),
        });
      }
    }
    return res;
  }

  async function dispatchPortMessage(event, port) {
    const rawData = event.data;
    if (!rawData || typeof rawData !== 'object') return;

    const envelope = packet.parse(rawData);
    if (!envelope) return;

    const action = envelope.action;
    const lowerAction = action.toLowerCase();
    const data = envelope.payload && typeof envelope.payload === 'object' ? envelope.payload : {};
    const envelopeType = envelope.type;
    const instanceId = instanceIdGetter();

    if (lowerAction !== 'ping' && lowerAction !== 'pong') {
      logger.log(`%c[SRemote:command] Iframe received command (port envelope) -> [${envelopeType}] ${action}`, 'color: #8b5cf6; font-weight: bold;', envelope);
    }

    switch (lowerAction) {
      case 'bridge_post': {
        const payload = data.payload;
        const targetOrigin = data.targetOrigin || '*';
        try {
          window.postMessage(payload, targetOrigin);
        } catch (err) {
          logger.warn('[sremote] Error executing bridge postMessage in iframe:', err);
        }
        return;
      }

      case 'ping': {
        resolver.resolveActiveMedia();
        const state = getVideoState(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
        const capabilities = getIframeCapabilities(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
        try {
          port.postMessage(
            packet.create({
              type: PACKET_TYPE.HEARTBEAT,
              action: 'pong',
              payload: {
                mediaType: resolver.getMediaType(),
                hasMedia: Boolean(resolver.getActiveMedia()),
                capabilities,
                state,
              },
              meta: { source: 'iframe', instanceId },
            }),
          );
        } catch {}
        return;
      }

      case 'disconnect': {
        const reason = data.reason || 'parent_disconnect';
        logger.log(`[sremote] Iframe received disconnect signal: ${reason}`);
        if (handshake?.resetConnection) {
          handshake.resetConnection(reason);
        } else if (ctx?.closeMediaPort) {
          ctx.closeMediaPort();
        }
        return;
      }

      default: {
        // Handle RPC requests (with seamless media command fallback)
        if (envelopeType === PACKET_TYPE.RPC_REQUEST || lowerAction === 'rpc_request') {
          const rpcId = envelope.id || data.rpcId;
          const targetAction = data.action || action;
          const targetParams = data.params !== undefined ? data.params : envelope.payload;

          if (actions.resolve(targetAction)) {
            const val = targetParams?.value !== undefined ? targetParams.value : targetParams;
            const res = await handleIncomingControl(targetAction, val, rpcId);
            resolver.resolveActiveMedia();
            const curState = getVideoState(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
            port.postMessage(packet.rpcRes(rpcId, { ...res, state: curState }, { source: 'iframe', instanceId }));
            return;
          }

          try {
            const res = await rpcRegistry.executeRpc(targetAction, targetParams);
            port.postMessage(packet.rpcRes(rpcId, ok(res, { action: targetAction, instanceId }), { source: 'iframe', instanceId }));
          } catch (err) {
            const isNotFound = String(err).includes('not found');
            port.postMessage(
              packet.rpcRes(
                rpcId,
                fail(isNotFound ? ERROR_CODE.METHOD_NOT_FOUND : ERROR_CODE.RPC_ERROR, String(err?.message || err), { action: targetAction, instanceId }),
                { source: 'iframe', instanceId },
              ),
            );
          }
          return;
        }

        // Handle media commands (explicit COMMAND envelope or known canonical/alias action)
        if (envelopeType === PACKET_TYPE.COMMAND || actions.resolve(action)) {
          const val = data.value !== undefined ? data.value : envelope.payload?.value;
          const res = await handleIncomingControl(action, val, envelope.id);

          if (envelope.id && port) {
            resolver.resolveActiveMedia();
            const curState = getVideoState(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
            try {
              port.postMessage(packet.ack(envelope.id, { ...res, state: curState }, { source: 'iframe', instanceId }));
            } catch {}
          }
        }
      }
    }
  }

  async function dispatchWindowMessage(event, mediaPort) {
    const data = event.data;

    // 1. Standardized Handshake v4 Packets
    if (isHandshakePacket(data)) {
      if (data.step === HANDSHAKE_STEPS.SYN_ACK || data.step === 'SYN_ACK') {
        handshake.handleSynAck(event, data);
        return;
      }
      if (data.step === HANDSHAKE_STEPS.DISCOVER || data.step === 'DISCOVER') {
        if (handshake.transportState === IFRAME_TRANSPORT_STATE.DISCONNECTED) {
          handshake.sendSyn(false);
        }
        return;
      }
      if (data.step === HANDSHAKE_STEPS.RESET || data.step === 'RESET') {
        if (handshake.resetConnection) {
          handshake.resetConnection('parent_reset_packet');
        }
        handshake.sendSyn(true);
        return;
      }
      return;
    }

    // Forward non-SRemote messages to parent over the MessagePort control channel
    const isSRemote = data && typeof data === 'object' && typeof data.type === 'string' && data.type.startsWith(NS);
    if (!isSRemote) {
      if (mediaPort && event.source !== window.top) {
        try {
          mediaPort.postMessage(packet.control('bridge_message', { data, origin: event.origin }, { source: 'iframe', instanceId: instanceIdGetter() }));
        } catch {}
      }
      return;
    }

    if (event.source === window || data.source === 'iframe') return;

    const action = data.type.slice(NS.length);
    const lowerAction = action.toLowerCase();
    const callerOrigin = event.origin || 'unknown_parent';

    logger.log(`%c[SRemote:command] Iframe received command/message (window) -> ${action}`, 'color: #ec4899; font-weight: bold;', { origin: callerOrigin, data });

    switch (lowerAction) {
      case 'syn_ack':
      case 'synack':
        handshake.handleSynAck(event, data);
        return;

      case 'hello':
        if (handshake.transportState === IFRAME_TRANSPORT_STATE.DISCONNECTED) {
          handshake.sendSyn(false);
        }
        return;

      default:
        if (actions.resolve(action)) {
          await handleIncomingControl(action, data.value);
        }
    }
  }

  return { dispatchPortMessage, dispatchWindowMessage, handleIncomingControl };
}
