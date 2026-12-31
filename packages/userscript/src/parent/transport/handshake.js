import { createHandshakePacket, ERROR_CODE, HANDSHAKE_STEPS, isHandshakePacket } from '@sremote/shared/public';
import { generateInstanceId, TransportState } from '@sremote/shared/internal';
import { logger } from '../../core/config.js';
import { createPermissionDialog } from '../../ui/permission-dialog.js';
import { failQueuedCommands } from '../queue.js';
import { setupPort } from './port-channel.js';

function findIframeBySource(instances, sourceWindowToInstanceMap, sourceWindow) {
  if (!sourceWindow || typeof document === 'undefined') return null;

  const cachedKey = sourceWindowToInstanceMap.get(sourceWindow);
  if (cachedKey) {
    const cachedEl = cachedKey?.nodeType === 1 ? cachedKey : instances.get(cachedKey)?.iframeEl;
    if (cachedEl?.isConnected) return cachedEl;
  }

  try {
    const iframes = document.querySelectorAll('iframe');
    for (let i = 0; i < iframes.length; i++) {
      if (iframes[i].contentWindow === sourceWindow) return iframes[i];
    }

    if (typeof window !== 'undefined' && window.frames) {
      for (let i = 0; i < window.frames.length; i++) {
        if (window.frames[i] === sourceWindow && iframes[i]) return iframes[i];
      }
    }
  } catch {}
  return null;
}

function sendSynReject({ source, sessionId, channelToken, iframeOrigin }) {
  try {
    const rejectPacket = createHandshakePacket({ step: HANDSHAKE_STEPS.SYN_ACK, sessionId, instanceId: channelToken, payload: { allowed: false, parentOrigin: location.origin } });
    source.postMessage(rejectPacket, iframeOrigin && iframeOrigin !== 'null' ? iframeOrigin : '*');
  } catch {}
  failQueuedCommands(ERROR_CODE.AUTH_FAILED, 'Permission denied by user');
}

export function createHandshakeHandler({ instanceManager, isHelloInitiated, terminateInstance }) {
  const { instances, setCurrentActiveInstanceId } = instanceManager;
  const sourceWindowToInstanceMap = new WeakMap();
  const pendingSynQueue = new Map();

  const onWindowMessage = event => {
    if (event.source === window) return;
    const raw = event.data;
    if (!isHandshakePacket(raw) || raw.data.step !== HANDSHAKE_STEPS.SYN) return;
    const data = raw.data;

    const sessionId = data.sessionId || generateInstanceId('sess');
    const payload = data.payload && typeof data.payload === 'object' ? data.payload : {};
    const iframeEl = findIframeBySource(instances, sourceWindowToInstanceMap, event.source);
    if (!iframeEl) {
      logger.scope('handshake').debug('Ignored SYN from nested or detached iframe (nested iframes are not supported).');
      return;
    }

    const channelToken = data.instanceId || generateInstanceId('ch');
    const targetKey = iframeEl;
    const iframeLoc = payload.location || '';
    const iframeOrigin = event.origin && event.origin !== 'null' ? event.origin : payload.origin || '*';

    const synLog = logger.scope('handshake');
    synLog.log(`Parent received SYN (Handshake v5) from ${iframeOrigin}`, { hasElement: Boolean(iframeEl), sessionId });

    if (event.source && typeof event.source === 'object') {
      try {
        sourceWindowToInstanceMap.set(event.source, targetKey);
      } catch {}
    }

    const existingInst = instances.get(targetKey);
    if (existingInst?.sessionId === sessionId && existingInst.transportState === TransportState.CONNECTED) {
      synLog.log(`Iframe already connected with sessionId '${sessionId}'. Re-handshake skipped.`);
      return;
    }

    const completeSynAck = () => {
      if (existingInst?.port) {
        try {
          existingInst.port.close();
        } catch {}
      }

      const channel = new MessageChannel();
      setupPort(
        { instanceManager, terminateInstance },
        {
          targetKey,
          channelToken,
          port: channel.port1,
          initialLocation: iframeLoc,
          initialOrigin: iframeOrigin,
          iframeEl,
          initialTransportState: TransportState.CONNECTING,
          sessionId,
        },
      );

      const inst = instances.get(targetKey);
      if (inst) {
        inst.authenticated = false;
        inst.sessionId = sessionId;
        setCurrentActiveInstanceId(targetKey);
        inst.hasMedia = Boolean(payload.hasMedia);
        if (payload.state) inst.state = payload.state;
        if (payload.mediaType) inst.mediaType = payload.mediaType;
        if (payload.capabilities) inst.capabilities = payload.capabilities;
        inst.lastSeen = Date.now();
      }

      const synAckPacket = createHandshakePacket({
        step: HANDSHAKE_STEPS.SYN_ACK,
        sessionId,
        instanceId: channelToken,
        payload: { allowed: true, parentOrigin: location.origin },
      });

      try {
        event.source.postMessage(synAckPacket, iframeOrigin && iframeOrigin !== 'null' ? iframeOrigin : '*', [channel.port2]);
      } catch (err) {
        synLog.warn('Failed to transfer MessagePort in SYN_ACK:', err);
      }
    };

    const rejectSyn = () => sendSynReject({ source: event.source, sessionId, channelToken, iframeOrigin });

    const processSyn = () => {
      createPermissionDialog({
        parentOrigin: location.origin,
        iframeOrigin,
        origin: iframeOrigin,
        isTop: true,
        onDecision: allowed => {
          if (allowed) completeSynAck();
          else rejectSyn();
        },
      });
    };

    if (!isHelloInitiated()) {
      synLog.log(`Deferred SYN from ${iframeOrigin} until top window calls sremote.hello()`);
      const now = Date.now();
      for (const [sId, item] of pendingSynQueue.entries()) {
        if (item.timestamp && now - item.timestamp > 60000) pendingSynQueue.delete(sId);
      }
      pendingSynQueue.set(sessionId, { processSyn, timestamp: now });
      return;
    }

    processSyn();
  };

  function discover(targetWindow = null) {
    const discoverPacket = createHandshakePacket({
      step: HANDSHAKE_STEPS.DISCOVER,
      sessionId: generateInstanceId('disc'),
      payload: { parentOrigin: location.origin },
    });

    if (targetWindow && typeof targetWindow.postMessage === 'function') {
      try {
        targetWindow.postMessage(discoverPacket, '*');
      } catch {}
      return;
    }

    const targets = new Set();
    try {
      const iframes = document.querySelectorAll('iframe');
      for (let i = 0; i < iframes.length; i++) {
        const win = iframes[i].contentWindow;
        if (win) targets.add(win);
      }
    } catch {}

    try {
      if (typeof window !== 'undefined' && window.frames) {
        for (let i = 0; i < window.frames.length; i++) {
          const win = window.frames[i];
          if (win) targets.add(win);
        }
      }
    } catch {}

    for (const win of targets) {
      try {
        win.postMessage(discoverPacket, '*');
      } catch {}
    }
  }

  function flushPendingSyns() {
    if (pendingSynQueue.size === 0) return;
    const synLog = logger.scope('handshake');
    synLog.log(`Flushing ${pendingSynQueue.size} pending SYN handshake(s) as hello() was called.`);
    const items = Array.from(pendingSynQueue.values());
    pendingSynQueue.clear();
    items.forEach(item => {
      try {
        item.processSyn();
      } catch (err) {
        synLog.warn('Failed to process deferred SYN:', err);
      }
    });
  }

  window.addEventListener('message', onWindowMessage);

  return {
    discover,
    flushPendingSyns,
    destroy: () => {
      window.removeEventListener('message', onWindowMessage);
      pendingSynQueue.clear();
    },
  };
}
