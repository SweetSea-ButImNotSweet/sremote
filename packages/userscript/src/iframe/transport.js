import { createHandshakePacket, DEFAULT_TIMEOUTS, HANDSHAKE_STEPS } from '@sremote/shared/public';
import { ConnectionStateMachine, generateInstanceId, TransportState } from '@sremote/shared/internal';
import { logger } from '../core/config.js';
import { VERSION } from '../core/constants.js';
import { showConnectedIndicator } from '../ui/indicator-badge.js';
import { getIframeCapabilities, getVideoState } from './controller.js';

/**
 * Transport Connection State for Iframe
 */
export function createIframeTransport(options) {
  const {
    ctx,
    instanceIdGetter = ctx ? () => ctx.instanceId : options.instanceIdGetter,
    setInstanceId = ctx ? id => (ctx.instanceId = id) : options.setInstanceId,
    resolver = ctx?.resolver || options.resolver,
    bindPort = ctx?.bindPort || options.bindPort,
    closeMediaPort = ctx?.closeMediaPort || options.closeMediaPort,
    notifyState = ctx?.notifyState || options.notifyState,
  } = options;

  let primaryAuthorizedOrigin = null;
  const fsm = new ConnectionStateMachine();
  let currentSessionId = generateInstanceId('sess');
  let synTimer = null;
  let synRetryCount = 0;

  function sendSyn(force = false) {
    if (typeof window === 'undefined' || !window.top || window.top === window) {
      return;
    }

    if (fsm.transportState === TransportState.CONNECTED && !force) {
      return;
    }

    fsm.transitionTransport(TransportState.CONNECTING);
    if (force || !currentSessionId) {
      currentSessionId = generateInstanceId('sess');
    }

    resolver.resolveActiveMedia();
    const hasActiveMedia = Boolean(resolver.getActiveMedia());

    const synPacket = createHandshakePacket({
      step: HANDSHAKE_STEPS.SYN,
      sessionId: currentSessionId,
      instanceId: instanceIdGetter() || null,
      payload: {
        origin: location.origin,
        location: location.href,
        version: VERSION,
        hasMedia: hasActiveMedia,
        mediaType: resolver.getMediaType() || (hasActiveMedia ? 'video' : 'idle'),
        capabilities: getIframeCapabilities(resolver),
        state: getVideoState(resolver),
      },
    });

    const log = logger.scope('handshake');
    log.log(`Iframe sending SYN (Handshake v5) ->`, { sessionId: currentSessionId, instanceId: instanceIdGetter() });

    try {
      window.top.postMessage(synPacket, '*');
    } catch (err) {
      log.warn('Failed to post SYN to window.top:', err);
    }

    // Retransmit SYN if no SYN_ACK after 3.0s and still CONNECTING (max 3 retries)
    if (synTimer) clearTimeout(synTimer);
    synTimer = setTimeout(() => {
      if (fsm.transportState === TransportState.CONNECTING && synRetryCount < DEFAULT_TIMEOUTS.synMaxRetries) {
        synRetryCount++;
        log.log(`Retrying SYN (attempt ${synRetryCount}/${DEFAULT_TIMEOUTS.synMaxRetries})...`);
        sendSyn(false);
      } else if (fsm.transportState === TransportState.CONNECTING) {
        log.warn('Handshake SYN timed out after max retries.');
        synRetryCount = 0;
        fsm.transitionTransport(TransportState.DISCONNECTED);
      }
    }, DEFAULT_TIMEOUTS.synRetryMs);
  }

  function handleSynAck(event, data) {
    const log = logger.scope('handshake');
    const secLog = logger.scope('security');

    // 1. Strict Anti-Spoofing: Must be from window.top
    if (typeof window !== 'undefined' && event.source !== window.top) {
      secLog.warn('Dropped SYN_ACK: sender is not window.top.');
      return;
    }

    // 2. Strict Session Verification: Must match currentSessionId
    const incomingSessionId = data.sessionId;
    if (!currentSessionId || incomingSessionId !== currentSessionId) {
      secLog.warn('Dropped SYN_ACK: invalid or expired sessionId.', { expected: currentSessionId, received: incomingSessionId });
      return;
    }

    if (synTimer) {
      clearTimeout(synTimer);
      synTimer = null;
    }

    // 3. Check permission decision if provided
    const payload = data.payload || data;
    if (payload.allowed === false) {
      fsm.transitionTransport(TransportState.DISCONNECTED);
      log.warn('Connection rejected by top parent.');
      return;
    }

    if (!event.ports || event.ports.length === 0) {
      log.warn('SYN_ACK received without MessagePort.');
      return;
    }

    const callerOrigin = event.origin || payload.parentOrigin || 'unknown_parent';
    primaryAuthorizedOrigin = callerOrigin;

    if (data.instanceId && typeof data.instanceId === 'string') {
      setInstanceId(data.instanceId);
    }

    // Bind dedicated private MessagePort
    closeMediaPort();
    const port = event.ports[0];
    bindPort(port);

    // Send ACK directly through the private MessagePort
    try {
      const ackPacket = createHandshakePacket({
        step: HANDSHAKE_STEPS.ACK,
        sessionId: currentSessionId,
        instanceId: instanceIdGetter() || null,
        payload: { status: 'ESTABLISHED', hasMedia: Boolean(resolver.getActiveMedia()), state: getVideoState(resolver) },
      });
      port.postMessage(ackPacket);
    } catch (err) {
      log.warn('Failed to post ACK over MessagePort:', err);
    }

    synRetryCount = 0;
    fsm.transitionTransport(TransportState.CONNECTED);
    showConnectedIndicator(callerOrigin, primaryAuthorizedOrigin);

    log.log(`Handshake v5 ESTABLISHED (MessagePort) with parent [${callerOrigin}]`);
  }

  function resetConnection(reason = 'disconnected') {
    const log = logger.scope('handshake');
    if (synTimer) {
      clearTimeout(synTimer);
      synTimer = null;
    }
    closeMediaPort();
    fsm.transitionTransport(TransportState.DISCONNECTED);
    synRetryCount = 0;
    currentSessionId = null;
    log.log(`Transport connection reset (${reason}).`);
  }

  return {
    get primaryAuthorizedOrigin() {
      return primaryAuthorizedOrigin;
    },
    get transportState() {
      return fsm.transportState;
    },
    get currentSessionId() {
      return currentSessionId;
    },
    sendSyn,
    handleSynAck,
    resetConnection,
  };
}
