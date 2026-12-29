import { actions, ERROR_CODE, fail, HANDSHAKE_STEPS, isHandshakePacket, ok, PACKET_TYPE, packet } from '@sremote/shared/public';
import { logger } from '../config.js';
import { getIframeCapabilities, getVideoState } from './controller.js';
import { IFRAME_TRANSPORT_STATE } from './transport.js';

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

  function reply(port, id, res) {
    if (!id || !port) return;
    try {
      port.postMessage(packet.ack(id, res, { instanceId: instanceIdGetter() }));
    } catch {}
  }

  function replyErr(port, id, code, message, action) {
    reply(port, id, fail(code, message, { action, instanceId: instanceIdGetter() }));
  }

  async function runCmd(cmd, port) {
    const { id, action, value } = cmd;
    const instanceId = instanceIdGetter();

    if (rpcRegistry?.customRpcActions?.has(action)) {
      try {
        const res = await rpcRegistry.executeRpc(action, value);
        const normalized = res && typeof res === 'object' && 'ok' in res ? res : ok(res, { action, instanceId });
        reply(port, id, normalized);
      } catch (err) {
        const code = String(err).includes('not found') ? ERROR_CODE.METHOD_NOT_FOUND : ERROR_CODE.RPC_ERROR;
        replyErr(port, id, code, String(err?.message || err), action);
      }
      return;
    }

    if (!actions.resolve(action)) {
      replyErr(port, id, ERROR_CODE.METHOD_NOT_FOUND, `Action '${action}' not found in iframe`, action);
      return;
    }

    const res = await executeControl(cmd);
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

    resolver.resolveActiveMedia();
    const state = getVideoState(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
    reply(port, id, { ...res, state });
  }

  async function dispatchPortMessage(event, port) {
    const msg = packet.parse(event.data);
    if (!msg) return;

    const instanceId = instanceIdGetter();

    if (msg.type === PACKET_TYPE.COMMAND) {
      logger.log(`%c[SRemote:command] Iframe received command -> ${msg.data.action}`, 'color: #8b5cf6; font-weight: bold;', msg);
      await runCmd(msg.data, port);
      return;
    }

    if (msg.type !== PACKET_TYPE.CONTROL) return;

    const action = msg.data.action.toLowerCase();
    const payload = msg.data.payload && typeof msg.data.payload === 'object' ? msg.data.payload : {};

    if (action === 'bridge_post') {
      try {
        window.postMessage(payload.payload, payload.targetOrigin || '*');
      } catch (err) {
        logger.warn('[sremote] Error executing bridge postMessage in iframe:', err);
      }
      return;
    }

    if (action === 'ping') {
      resolver.resolveActiveMedia();
      const state = getVideoState(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
      const capabilities = getIframeCapabilities(null, resolver.getActiveMedia(), resolver.resolveActiveMedia);
      try {
        port.postMessage(
          packet.control(
            'pong',
            { mediaType: resolver.getMediaType(), hasMedia: Boolean(resolver.getActiveMedia()), capabilities, state },
            instanceId,
          ),
        );
      } catch {}
      return;
    }

    if (action === 'disconnect') {
      const reason = payload.reason || 'parent_disconnect';
      logger.log(`[sremote] Iframe received disconnect signal: ${reason}`);
      if (handshake?.resetConnection) handshake.resetConnection(reason);
      else if (ctx?.closeMediaPort) ctx.closeMediaPort();
    }
  }

  async function dispatchWindowMessage(event, mediaPort) {
    const raw = event.data;

    if (isHandshakePacket(raw)) {
      const { step } = raw.data;
      if (step === HANDSHAKE_STEPS.SYN_ACK) {
        handshake.handleSynAck(event, raw.data);
      } else if (step === HANDSHAKE_STEPS.DISCOVER) {
        if (handshake.transportState === IFRAME_TRANSPORT_STATE.DISCONNECTED) handshake.sendSyn(false);
      } else if (step === HANDSHAKE_STEPS.RESET) {
        handshake.resetConnection?.('parent_reset_packet');
        handshake.sendSyn(true);
      }
      return;
    }

    // Forward non-SRemote messages from nested child frames to parent over the MessagePort control channel
    if (mediaPort && event.source !== window && event.source !== window.top && raw && typeof raw === 'object') {
      try {
        mediaPort.postMessage(packet.control('bridge_message', { data: raw, origin: event.origin }, instanceIdGetter()));
      } catch {}
    }
  }

  return { dispatchPortMessage, dispatchWindowMessage };
}
