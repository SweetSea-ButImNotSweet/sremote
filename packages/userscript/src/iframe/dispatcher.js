import { actions, CONTROL_ACTIONS, ERROR_CODE, fail, HANDSHAKE_STEPS, isHandshakePacket, ok, PACKET_TYPE, packet } from '@sremote/shared/public';
import { logger } from '../core/config.js';
import { getIframeCapabilities, getVideoState } from './controller.js';
import { TransportState } from '@sremote/shared/internal';

/**
 * Creates the flat WirePacket dispatcher for MessagePort and Window channels.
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

  function reply(port, id, result) {
    if (!id || !port) return;
    try {
      port.postMessage(packet.ack(id, result, { instanceId: instanceIdGetter() }));
    } catch {}
  }

  function replyError({ port, id, code, message, action }) {
    reply(port, id, fail(code, message, { action, instanceId: instanceIdGetter() }));
  }

  async function runCommand(command, port) {
    const { id, action, value } = command;
    const instanceId = instanceIdGetter();

    if (rpcRegistry?.customRpcActions?.has(action)) {
      try {
        const result = await rpcRegistry.executeRpc(action, value);
        const normalized = result && typeof result === 'object' && 'ok' in result ? result : ok(result, { action, instanceId });
        reply(port, id, normalized);
      } catch (error) {
        const code = String(error).includes('not found') ? ERROR_CODE.METHOD_NOT_FOUND : ERROR_CODE.RPC_ERROR;
        replyError({ port, id, code, message: String(error?.message || error), action });
      }
      return;
    }

    const canonical = actions.resolve(action);
    if (!canonical) {
      replyError({ port, id, code: ERROR_CODE.METHOD_NOT_FOUND, message: `Action '${action}' not found in iframe`, action });
      return;
    }

    const result = await executeControl(command, canonical);
    if (!result?.ok) {
      if (result?.error?.code === ERROR_CODE.NO_MEDIA_FOUND && !resolver.getActiveMedia()) {
        logger.warn(`[sremote] Command '${action}' failed: No media element or MediaSession handler found in frame.`);
        emitToParent('noMedia', { action, reason: ERROR_CODE.NO_MEDIA_FOUND, message: result.error.message });
      } else if (result?.autoplayBlocked) {
        emitToParent('autoplay:blocked', {
          error: result.error?.code || ERROR_CODE.NOT_ALLOWED_ERROR,
          message: result.error?.message || 'Autoplay blocked by browser policy',
          state: getVideoState(resolver),
        });
      }
    }

    const state = getVideoState(resolver);
    reply(port, id, { ...result, state });
  }

  async function dispatchPortMessage(event, port) {
    const message = packet.parse(event.data);
    if (!message) return;

    const instanceId = instanceIdGetter();

    if (message.type === PACKET_TYPE.COMMAND) {
      logger.log(`%c[SRemote:command] Iframe received command -> ${message.data.action}`, 'color: #8b5cf6; font-weight: bold;', message);
      await runCommand(message.data, port);
      return;
    }

    if (message.type !== PACKET_TYPE.CONTROL) return;

    const action = message.data.action.toLowerCase();
    const payload = message.data.payload && typeof message.data.payload === 'object' ? message.data.payload : {};

    if (action === CONTROL_ACTIONS.BRIDGE_POST) {
      try {
        window.postMessage(payload.payload, payload.targetOrigin || '*');
      } catch (error) {
        logger.warn('[sremote] Error executing bridge postMessage in iframe:', error);
      }
      return;
    }

    if (action === CONTROL_ACTIONS.PING) {
      resolver.resolveActiveMedia();
      const state = getVideoState(resolver);
      const capabilities = getIframeCapabilities(resolver);
      try {
        port.postMessage(
          packet.control(CONTROL_ACTIONS.PONG, { mediaType: resolver.getMediaType(), hasMedia: Boolean(resolver.getActiveMedia()), capabilities, state }, instanceId),
        );
      } catch {}
      return;
    }

    if (action === CONTROL_ACTIONS.DISCONNECT) {
      const reason = payload.reason || 'parent_disconnect';
      logger.log(`[sremote] Iframe received disconnect signal: ${reason}`);
      if (handshake?.resetConnection) handshake.resetConnection(reason);
      else if (ctx?.closeMediaPort) ctx.closeMediaPort();
    }
  }

  async function dispatchWindowMessage(event, _mediaPort) {
    const raw = event.data;

    if (isHandshakePacket(raw)) {
      const { step } = raw.data;
      if (step === HANDSHAKE_STEPS.SYN_ACK) {
        handshake.handleSynAck(event, raw.data);
      } else if (step === HANDSHAKE_STEPS.DISCOVER) {
        if (handshake.transportState === TransportState.DISCONNECTED) handshake.sendSyn(false);
      } else if (step === HANDSHAKE_STEPS.RESET) {
        handshake.resetConnection?.('parent_reset_packet');
        handshake.sendSyn(true);
      }
    }
  }

  return { dispatchPortMessage, dispatchWindowMessage };
}
