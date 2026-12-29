import { PACKET_TYPE as PUB_PACKET_TYPE, packet as pubPacket } from '@sremote/shared/public';
import { createFSM, MediaState, TransportState } from '@sremote/shared/internal';
import { logger } from '../../config.js';
import { flushPendingCommands, pendingCmds } from '../queue.js';

function getDomainOrOrigin(urlOrOrigin) {
  if (!urlOrOrigin) return '';
  try {
    return new URL(urlOrOrigin, typeof location !== 'undefined' ? location.href : 'http://localhost').hostname.toLowerCase();
  } catch {
    return String(urlOrOrigin).replace(/^https?:\/\//i, '').split('/')[0].toLowerCase();
  }
}

export function setupPort(ctx, { instanceId, port, initialLocation, initialOrigin, iframeEl = null, initialTransportState = ctx.TRANSPORT_STATE.CONNECTED, sessionId = null }) {
  const { instances, assignedIframeIdMap, tagManager, removeInstance, emitGlobalEvent, setCurrentActiveInstanceId } = ctx.instanceManager;
  const newLocationOrOrigin = initialLocation || initialOrigin || '';

  if (instances.size > 0 && newLocationOrOrigin && iframeEl) {
    for (const [oldId, oldInst] of Array.from(instances.entries())) {
      if (oldId !== instanceId) {
        const oldIframe = oldInst?.iframeEl || assignedIframeIdMap.get(oldId);
        if (oldIframe && oldIframe === iframeEl) {
          logger
            .scope('transport')
            .log(`Same iframe DOM node re-navigated (${getDomainOrOrigin(oldInst?.location || oldInst?.origin)} -> ${getDomainOrOrigin(newLocationOrOrigin)}): evicting ${oldId}`);
          try {
            oldInst?.port?.close();
          } catch {}
          removeInstance(oldId, 'iframe_navigated');
        }
      }
    }
  }

  setCurrentActiveInstanceId(instanceId);
  if (port) ctx.portToInstanceMap.set(port, instanceId);

  const fsm = createFSM({ transportState: initialTransportState === ctx.TRANSPORT_STATE.CONNECTED ? TransportState.CONNECTED : TransportState.CONNECTING });
  const item = {
    port,
    location: initialLocation,
    origin: initialOrigin,
    sessionId,
    note: '',
    state: null,
    mediaType: null,
    capabilities: null,
    lastSeen: Date.now(),
    status: initialTransportState === ctx.TRANSPORT_STATE.CONNECTED ? 'ready' : 'connecting',
    transportState: initialTransportState,
    fsm,
    iframeEl: iframeEl || assignedIframeIdMap.get(instanceId) || null,
    authenticated: false,
    hasMedia: false,
  };
  instances.set(instanceId, item);
  if (item.iframeEl) tagManager?.syncElement(instanceId, item.iframeEl);

  if (item.status === 'ready') {
    flushPendingCommands(instanceId, port, tagManager?.resolve);
  }

  port.onmessage = e => {
    const rawData = e.data;
    if (!rawData || typeof rawData !== 'object') return;

    const msg = pubPacket.parse(rawData);
    if (!msg) return;

    const envelopeType = msg.type;
    const body = msg.data;
    const action =
      envelopeType === PUB_PACKET_TYPE.EVENT
        ? body.event
        : envelopeType === PUB_PACKET_TYPE.HANDSHAKE
          ? body.step
          : envelopeType === PUB_PACKET_TYPE.ACK
            ? 'ack'
            : body.action || '';
    const lowerAction = String(action || '').toLowerCase();
    const data =
      envelopeType === PUB_PACKET_TYPE.EVENT
        ? body
        : envelopeType === PUB_PACKET_TYPE.ACK
          ? body
          : body.payload && typeof body.payload === 'object'
            ? body.payload
            : {};

    item.lastSeen = Date.now();
    if (lowerAction !== 'ping' && lowerAction !== 'pong') {
      logger.scope('transport').debug(`Parent received (port) -> [${envelopeType}] ${action}`, { instanceId, msg });
    }

    // 1. Command ACK (strictly PACKET_TYPE.ACK so Handshake v5 ACK is never swallowed)
    if (envelopeType === PUB_PACKET_TYPE.ACK) {
      const cmdId = body.id;
      const req = pendingCmds.get(cmdId);
      if (req) {
        clearTimeout(req.timer);
        pendingCmds.delete(cmdId);
        if (data.state) item.state = data.state;
        req.resolve?.({ ...data, instanceId, action: req.action, state: data.state ?? item.state });
      }
      return;
    }

    // 2. Heartbeat Pong
    if (lowerAction === 'pong' && envelopeType === PUB_PACKET_TYPE.CONTROL) {
      if (item.transportState === ctx.TRANSPORT_STATE.CONNECTING) {
        item.transportState = ctx.TRANSPORT_STATE.CONNECTED;
        item.status = 'ready';
        fsm.transitionTransport(TransportState.CONNECTED);
        flushPendingCommands(instanceId, port, tagManager?.resolve);
      }
      if (data.state) item.state = data.state;
      if (data.mediaType) item.mediaType = data.mediaType;
      if (data.capabilities) item.capabilities = data.capabilities;
      return;
    }

    // 3. Terminal Transport Disconnect
    if (lowerAction === 'disconnect') {
      fsm.transitionTransport(TransportState.TERMINATED);
      ctx.terminateInstance(instanceId, lowerAction);
      return;
    }

    // 4. Media State Change: nomedia
    if (lowerAction === 'nomedia') {
      logger.scope('media').log(`Instance '${instanceId}' has no active media. Port preserved.`);
      item.hasMedia = false;
      fsm.transitionMedia(MediaState.NO_MEDIA);
      if (item.state && typeof item.state === 'object') {
        item.state = { ...item.state, paused: true };
      }
      ctx.onMediaStateChange({ instanceId, hasMedia: false, event: lowerAction });
      emitGlobalEvent('noMedia', { instanceId, hasMedia: false, reason: data.reason || 'detached', event: 'noMedia' });
      return;
    }

    // 5. Handshake v5 ACK on Port
    if ((envelopeType === PUB_PACKET_TYPE.HANDSHAKE && lowerAction === 'ack') || lowerAction === 'accept') {
      item.authenticated = true;
      item.transportState = ctx.TRANSPORT_STATE.CONNECTED;
      item.status = 'ready';
      fsm.transitionTransport(TransportState.CONNECTED);
      if (typeof data.hasMedia === 'boolean') {
        item.hasMedia = data.hasMedia;
        if (data.hasMedia) fsm.transitionMedia(MediaState.READY);
      }
      if (data.state) item.state = data.state;
      if (data.mediaType) item.mediaType = data.mediaType;
      if (data.capabilities) item.capabilities = data.capabilities;
      flushPendingCommands(instanceId, port, tagManager?.resolve);
      emitGlobalEvent('accept', { ...data, instanceId, event: 'accept' });
      return;
    }

    // 6. Media State Updates
    if (typeof data.hasMedia === 'boolean') {
      item.hasMedia = data.hasMedia;
      if (data.hasMedia && fsm.mediaState === MediaState.NO_MEDIA) {
        fsm.transitionMedia(MediaState.READY);
      }
    }
    if (data.state) item.state = data.state;
    if (data.mediaType) item.mediaType = data.mediaType;
    if (data.capabilities) item.capabilities = data.capabilities;

    if (lowerAction === 'play' || lowerAction === 'playing') {
      fsm.transitionMedia(MediaState.PLAYING);
      setCurrentActiveInstanceId(instanceId);
    } else if (lowerAction === 'pause') {
      fsm.transitionMedia(MediaState.PAUSED);
    } else if (lowerAction === 'ended') {
      fsm.transitionMedia(MediaState.ENDED);
    }

    if (lowerAction === 'bridge_message') {
      const bridgePayload = { source: 'iframe', instanceId, data: data.data, origin: data.origin, location: item.location };
      emitGlobalEvent('iframe:message', bridgePayload);
      emitGlobalEvent('message', bridgePayload);
      ctx.onBridgeMessage(bridgePayload);
      return;
    }

    const forwardedPayload =
      typeof data === 'object' && data !== null
        ? { ...data, instanceId, event: data.event || action }
        : { value: data, instanceId, event: action };

    ctx.onMediaMessage({ action, data: forwardedPayload, instanceId });
    emitGlobalEvent(action, forwardedPayload);

    if (data.state) {
      ctx.onMediaStateChange({ instanceId, state: data.state, mediaType: data.mediaType || item.mediaType, event: action });
    }
  };
}
