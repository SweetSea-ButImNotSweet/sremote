import { PACKET_TYPE as PUB_PACKET_TYPE, packet as pubPacket } from '@sremote/shared/public';
import { createConnectionStateMachine, MediaState, TransportState } from '@sremote/shared/internal';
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

function parsePortPacket(rawData) {
  if (!rawData || typeof rawData !== 'object') return null;
  const message = pubPacket.parse(rawData);
  if (!message) return null;

  const envelopeType = message.type;
  const body = message.data;
  const action =
    envelopeType === PUB_PACKET_TYPE.EVENT
      ? body.event
      : envelopeType === PUB_PACKET_TYPE.HANDSHAKE
        ? body.step
        : envelopeType === PUB_PACKET_TYPE.ACK
          ? 'ack'
          : body.action || '';
  const data =
    envelopeType === PUB_PACKET_TYPE.EVENT || envelopeType === PUB_PACKET_TYPE.ACK
      ? body
      : body.payload && typeof body.payload === 'object'
        ? body.payload
        : {};

  return { message, envelopeType, body, action, lowerAction: String(action || '').toLowerCase(), data };
}

function syncItemSnapshot(item, data) {
  if (data.state) item.state = data.state;
  if (data.mediaType) item.mediaType = data.mediaType;
  if (data.capabilities) item.capabilities = data.capabilities;
}

function handleCommandAck({ instanceId, item, body, data }) {
  const pending = pendingCmds.get(body.id);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingCmds.delete(body.id);
  if (data.state) item.state = data.state;
  pending.resolve?.({ ...data, instanceId, action: pending.action, state: data.state ?? item.state });
}

function handleControlPacket({ ctx, instanceId, item, port, lowerAction, data }) {
  const { tagManager, emitGlobalEvent } = ctx.instanceManager;

  if (lowerAction === 'pong') {
    if (item.authenticated && item.fsm.transportState === TransportState.CONNECTING) {
      item.fsm.transitionTransport(TransportState.CONNECTED);
      flushPendingCommands(instanceId, port, tagManager?.resolve);
    }
    syncItemSnapshot(item, data);
    return true;
  }

  if (lowerAction === 'bridge_message') {
    const bridgePayload = { source: 'iframe', instanceId, data: data.data, origin: data.origin, location: item.location };
    emitGlobalEvent('iframe:message', bridgePayload);
    emitGlobalEvent('message', bridgePayload);
    ctx.onBridgeMessage(bridgePayload);
    return true;
  }

  return false;
}

function handleHandshakeAck({ ctx, instanceId, item, port, data }) {
  const { tagManager, emitGlobalEvent } = ctx.instanceManager;
  item.authenticated = true;
  item.fsm.transitionTransport(TransportState.CONNECTED);
  if (typeof data.hasMedia === 'boolean') {
    item.hasMedia = data.hasMedia;
    if (data.hasMedia) item.fsm.transitionMedia(MediaState.READY);
  }
  syncItemSnapshot(item, data);
  flushPendingCommands(instanceId, port, tagManager?.resolve);
  emitGlobalEvent('accept', { ...data, instanceId, event: 'accept' });
}

function handleMediaEvent({ ctx, instanceId, item, action, lowerAction, data }) {
  const { emitGlobalEvent, setCurrentActiveInstanceId } = ctx.instanceManager;

  if (lowerAction === 'nomedia') {
    logger.scope('media').log(`Instance '${instanceId}' has no active media. Port preserved.`);
    item.hasMedia = false;
    item.fsm.transitionMedia(MediaState.NO_MEDIA);
    if (item.state && typeof item.state === 'object') {
      item.state = { ...item.state, paused: true };
    }
    ctx.onMediaStateChange({ instanceId, hasMedia: false, event: lowerAction });
    emitGlobalEvent('noMedia', { instanceId, hasMedia: false, reason: data.reason || 'detached', event: 'noMedia' });
    return;
  }

  if (typeof data.hasMedia === 'boolean') {
    item.hasMedia = data.hasMedia;
    if (data.hasMedia && item.fsm.mediaState === MediaState.NO_MEDIA) {
      item.fsm.transitionMedia(MediaState.READY);
    }
  }
  syncItemSnapshot(item, data);

  if (lowerAction === 'play' || lowerAction === 'playing') {
    item.fsm.transitionMedia(MediaState.PLAYING);
    setCurrentActiveInstanceId(instanceId);
  } else if (lowerAction === 'pause') {
    item.fsm.transitionMedia(MediaState.PAUSED);
  } else if (lowerAction === 'ended') {
    item.fsm.transitionMedia(MediaState.ENDED);
  }

  const forwardedPayload =
    typeof data === 'object' && data !== null ? { ...data, instanceId, event: data.event || action } : { value: data, instanceId, event: action };
  emitGlobalEvent(action, forwardedPayload);

  if (data.state) {
    ctx.onMediaStateChange({ instanceId, state: data.state, mediaType: data.mediaType || item.mediaType, event: action });
  }
}

function evictReplacedIframe({ ctx, instanceId, iframeEl, newLocationOrOrigin }) {
  const { instances, assignedIframeIdMap, removeInstance } = ctx.instanceManager;
  if (instances.size === 0 || !newLocationOrOrigin || !iframeEl) return;

  for (const [oldId, oldInst] of Array.from(instances.entries())) {
    if (oldId === instanceId) continue;
    const oldIframe = oldInst?.iframeEl || assignedIframeIdMap.get(oldId);
    if (!oldIframe || oldIframe !== iframeEl) continue;
    logger
      .scope('transport')
      .log(`Same iframe DOM node re-navigated (${getDomainOrOrigin(oldInst?.location || oldInst?.origin)} -> ${getDomainOrOrigin(newLocationOrOrigin)}): evicting ${oldId}`);
    try {
      oldInst?.port?.close();
    } catch {}
    removeInstance(oldId, 'iframe_navigated');
  }
}

export function setupPort(ctx, { instanceId, port, initialLocation, initialOrigin, iframeEl = null, initialTransportState = ctx.TRANSPORT_STATE.CONNECTED, sessionId = null }) {
  const { instances, assignedIframeIdMap, tagManager, setCurrentActiveInstanceId } = ctx.instanceManager;
  evictReplacedIframe({ ctx, instanceId, iframeEl, newLocationOrOrigin: initialLocation || initialOrigin || '' });

  setCurrentActiveInstanceId(instanceId);
  if (port) ctx.portToInstanceMap.set(port, instanceId);

  const fsm = createConnectionStateMachine({ transportState: initialTransportState === ctx.TRANSPORT_STATE.CONNECTED ? TransportState.CONNECTED : TransportState.CONNECTING });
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
    get status() {
      return fsm.transportState === TransportState.CONNECTED ? 'ready' : fsm.transportState.toLowerCase();
    },
    get transportState() {
      return fsm.transportState;
    },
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

  port.onmessage = event => {
    const parsed = parsePortPacket(event.data);
    if (!parsed) return;

    const { message, envelopeType, body, action, lowerAction, data } = parsed;
    item.lastSeen = Date.now();
    if (lowerAction !== 'ping' && lowerAction !== 'pong') {
      logger.scope('transport').debug(`Parent received (port) -> [${envelopeType}] ${action}`, { instanceId, message });
    }

    if (envelopeType === PUB_PACKET_TYPE.ACK) {
      handleCommandAck({ instanceId, item, body, data });
      return;
    }

    if (envelopeType === PUB_PACKET_TYPE.CONTROL && handleControlPacket({ ctx, instanceId, item, port, lowerAction, data })) {
      return;
    }

    if (lowerAction === 'disconnect') {
      fsm.transitionTransport(TransportState.TERMINATED);
      ctx.terminateInstance(instanceId, lowerAction);
      return;
    }

    if ((envelopeType === PUB_PACKET_TYPE.HANDSHAKE && lowerAction === 'ack') || lowerAction === 'accept') {
      handleHandshakeAck({ ctx, instanceId, item, port, data });
      return;
    }

    handleMediaEvent({ ctx, instanceId, item, action, lowerAction, data });
  };
}
