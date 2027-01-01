import { PACKET_TYPE as PUB_PACKET_TYPE, packet as pubPacket } from '@sremote/shared/public';
import { ConnectionStateMachine, MediaState, TransportState } from '@sremote/shared/internal';
import { logger } from '../../core/config.js';
import { flushPendingCommands, pendingCmds } from '../queue.js';

function getDomainOrOrigin(urlOrOrigin) {
  if (!urlOrOrigin) return '';
  try {
    return new URL(urlOrOrigin, typeof location !== 'undefined' ? location.href : 'http://localhost').hostname.toLowerCase();
  } catch {
    return String(urlOrOrigin)
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .toLowerCase();
  }
}

function parsePortPacket(rawData) {
  if (!rawData || typeof rawData !== 'object') return null;
  const message = pubPacket.parse(rawData);
  if (!message) return null;

  const envelopeType = message.type;
  const body = message.data;
  const action =
    envelopeType === PUB_PACKET_TYPE.EVENT ? body.event : envelopeType === PUB_PACKET_TYPE.HANDSHAKE ? body.step : envelopeType === PUB_PACKET_TYPE.ACK ? 'ack' : body.action || '';
  const data = envelopeType === PUB_PACKET_TYPE.EVENT || envelopeType === PUB_PACKET_TYPE.ACK ? body : body.payload && typeof body.payload === 'object' ? body.payload : {};

  return { message, envelopeType, body, action, lowerAction: String(action || '').toLowerCase(), data };
}

function syncItemSnapshot(item, data) {
  if (data.state) item.state = data.state;
  if (data.mediaType) item.mediaType = data.mediaType;
  if (data.capabilities) item.capabilities = data.capabilities;
}

function handleCommandAck({ item, body, data }) {
  const pending = pendingCmds.get(body.id);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingCmds.delete(body.id);
  if (data.state) item.state = data.state;
  pending.resolve?.({ ...data, target: item.target, element: item.element, action: pending.action, state: data.state ?? item.state });
}

function handleControlPacket({ instanceManager, targetKey, item, port, lowerAction, data }) {
  const { tagManager } = instanceManager;

  if (lowerAction === 'pong') {
    if (item.authenticated && item.fsm.transportState === TransportState.CONNECTING) {
      item.fsm.transitionTransport(TransportState.CONNECTED);
      flushPendingCommands(targetKey, port, target => tagManager.resolve(target));
    }
    syncItemSnapshot(item, data);
    return true;
  }

  if (lowerAction === 'bridge_message') {
    const bridgePayload = { source: 'iframe', target: item.target, element: item.element, data: data.data, origin: data.origin, location: item.location };
    instanceManager.emitGlobalEvent('iframe:message', bridgePayload);
    instanceManager.emitGlobalEvent('message', bridgePayload);
    return true;
  }

  return false;
}

function handleHandshakeAck({ instanceManager, targetKey, item, port, data }) {
  const { tagManager } = instanceManager;
  item.authenticated = true;
  item.fsm.transitionTransport(TransportState.CONNECTED);
  if (typeof data.hasMedia === 'boolean') {
    item.hasMedia = data.hasMedia;
    if (data.hasMedia) item.fsm.transitionMedia(MediaState.READY);
  }
  syncItemSnapshot(item, data);
  flushPendingCommands(targetKey, port, target => tagManager.resolve(target));
  instanceManager.emitGlobalEvent('accept', { ...data, target: item.target, element: item.element, event: 'accept' });
}

function handleMediaEvent({ instanceManager, targetKey, item, action, lowerAction, data }) {
  if (lowerAction === 'nomedia') {
    logger.scope('media').log('Instance has no active media. Port preserved.');
    item.hasMedia = false;
    item.fsm.transitionMedia(MediaState.NO_MEDIA);
    if (item.state && typeof item.state === 'object') {
      item.state = { ...item.state, paused: true };
    }
    instanceManager.emitGlobalEvent('noMedia', { target: item.target, element: item.element, hasMedia: false, reason: data.reason || 'detached', event: 'noMedia' });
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
    instanceManager.currentActiveInstanceId = targetKey;
  } else if (lowerAction === 'pause') {
    item.fsm.transitionMedia(MediaState.PAUSED);
  } else if (lowerAction === 'ended') {
    item.fsm.transitionMedia(MediaState.ENDED);
  }

  const forwardedPayload =
    typeof data === 'object' && data !== null
      ? { ...data, target: item.target, element: item.element, event: data.event || action }
      : { value: data, target: item.target, element: item.element, event: action };
  instanceManager.emitGlobalEvent(action, forwardedPayload);
}

function evictReplacedIframe({ instanceManager, targetKey, iframeEl, newLocationOrOrigin }) {
  const { instances } = instanceManager;
  if (instances.size === 0 || !newLocationOrOrigin || !iframeEl) return;

  for (const [oldKey, oldInst] of Array.from(instances.entries())) {
    if (oldKey === targetKey) continue;
    const oldIframe = oldInst?.iframeEl || oldInst?.element;
    if (!oldIframe || oldIframe !== iframeEl) continue;
    logger.scope('transport').log(`Same iframe DOM node re-navigated (${getDomainOrOrigin(oldInst?.location || oldInst?.origin)} -> ${getDomainOrOrigin(newLocationOrOrigin)})`);
    try {
      oldInst?.port?.close();
    } catch {}
    instanceManager.removeInstance(oldKey, 'iframe_navigated');
  }
}

export function setupPort(
  { instanceManager, terminateInstance },
  { targetKey, channelToken = null, instanceId = null, port, initialLocation, initialOrigin, iframeEl = null, initialTransportState = TransportState.CONNECTED, sessionId = null },
) {
  const key = targetKey || iframeEl || instanceId || channelToken;
  const { tagManager } = instanceManager;
  evictReplacedIframe({ instanceManager, targetKey: key, iframeEl, newLocationOrOrigin: initialLocation || initialOrigin || '' });

  instanceManager.currentActiveInstanceId = key;

  const fsm = new ConnectionStateMachine({ transportState: initialTransportState === TransportState.CONNECTED ? TransportState.CONNECTED : TransportState.CONNECTING });
  const resolvedIframe = iframeEl || (key?.nodeType === 1 ? key : null);
  const item = instanceManager.register(key, {
    source: 'iframe',
    port,
    channelToken: channelToken || (typeof key === 'string' ? key : null),
    location: initialLocation,
    origin: initialOrigin,
    sessionId,
    note: '',
    state: null,
    mediaType: null,
    capabilities: null,
    lastSeen: Date.now(),
    status: fsm.transportState === TransportState.CONNECTED ? 'ready' : fsm.transportState.toLowerCase(),
    fsm,
    element: resolvedIframe,
    iframeEl: resolvedIframe,
    authenticated: false,
    hasMedia: false,
  });
  Object.defineProperties(item, {
    status: { enumerable: true, configurable: true, get: () => (fsm.transportState === TransportState.CONNECTED ? 'ready' : fsm.transportState.toLowerCase()) },
    transportState: { enumerable: true, configurable: true, get: () => fsm.transportState },
  });

  if (item.status === 'ready') {
    flushPendingCommands(key, port, tagManager?.resolve);
  }

  port.onmessage = event => {
    const parsed = parsePortPacket(event.data);
    if (!parsed) return;

    const { message, envelopeType, body, action, lowerAction, data } = parsed;
    item.lastSeen = Date.now();
    if (lowerAction !== 'ping' && lowerAction !== 'pong') {
      logger.scope('transport').debug(`Parent received (port) -> [${envelopeType}] ${action}`, { message });
    }

    if (envelopeType === PUB_PACKET_TYPE.ACK) {
      handleCommandAck({ item, body, data });
      return;
    }

    if (envelopeType === PUB_PACKET_TYPE.CONTROL && handleControlPacket({ instanceManager, targetKey: key, item, port, lowerAction, data })) {
      return;
    }

    if (lowerAction === 'disconnect') {
      fsm.transitionTransport(TransportState.TERMINATED);
      terminateInstance(key, lowerAction);
      return;
    }

    if ((envelopeType === PUB_PACKET_TYPE.HANDSHAKE && lowerAction === 'ack') || lowerAction === 'accept') {
      handleHandshakeAck({ instanceManager, targetKey: key, item, port, data });
      return;
    }

    handleMediaEvent({ instanceManager, targetKey: key, item, action, lowerAction, data });
  };
}
