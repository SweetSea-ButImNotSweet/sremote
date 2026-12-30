import { createHandshakePacket, ERROR_CODE, HANDSHAKE_STEPS, isHandshakePacket, packet } from '@sremote/shared/public';
import { generateInstanceId } from '@sremote/shared/internal';
import { logger } from '../../config.js';
import { createPermissionDialog } from '../../ui/permission-dialog.js';
import { failQueuedCommands } from '../queue.js';
import { setupPort } from './port-channel.js';

function findIframeBySource(ctx, sourceWindow, root = document) {
  if (!sourceWindow || !root) return null;
  const { instances, assignedIframeIdMap } = ctx.instanceManager;

  if (root === document) {
    const cachedId = ctx.sourceWindowToInstanceMap.get(sourceWindow);
    if (cachedId) {
      const cachedEl = assignedIframeIdMap.get(cachedId) || instances.get(cachedId)?.iframeEl;
      if (cachedEl?.isConnected) return cachedEl;
    }
  }

  try {
    const iframes = root.querySelectorAll ? root.querySelectorAll('iframe') : [];
    for (let i = 0; i < iframes.length; i++) {
      if (iframes[i].contentWindow === sourceWindow) return iframes[i];
      try {
        const childDoc = iframes[i].contentDocument || iframes[i].contentWindow?.document;
        if (childDoc) {
          const nested = findIframeBySource(ctx, sourceWindow, childDoc);
          if (nested) return nested;
        }
      } catch {}
    }

    if (root === document && typeof window !== 'undefined' && window.frames) {
      for (let i = 0; i < window.frames.length; i++) {
        if (window.frames[i] === sourceWindow && iframes[i]) return iframes[i];
      }
    }
  } catch {}
  return null;
}

function resolvePreAssignedId(iframeEl, iframeToAssignedIdMap) {
  if (!iframeEl) return null;
  const directId = iframeEl.getAttribute('data-sremote-id') || iframeToAssignedIdMap.get(iframeEl) || iframeEl.id || null;
  if (directId) return directId;

  if (iframeEl.name && typeof iframeEl.name === 'string') {
    const nameMatch = iframeEl.name.match(/(?:sremote_id|data-sremote-id)=([^&;\s]+)/i);
    if (nameMatch) return decodeURIComponent(nameMatch[1]);
  }
  const closestWithId = iframeEl.closest?.('[data-sremote-id]');
  return closestWithId ? closestWithId.getAttribute('data-sremote-id') : null;
}

function sendSynReject({ source, sessionId, instanceId, iframeOrigin }) {
  try {
    const rejectPacket = createHandshakePacket({ step: HANDSHAKE_STEPS.SYN_ACK, sessionId, instanceId, payload: { allowed: false, parentOrigin: location.origin } });
    source.postMessage(rejectPacket, iframeOrigin && iframeOrigin !== 'null' ? iframeOrigin : '*');
  } catch {}
  failQueuedCommands(ERROR_CODE.AUTH_FAILED, 'Permission denied by user');
}

export function createHandshakeHandler(ctx) {
  const { instances, assignedIframeIdMap, iframeToAssignedIdMap, setCurrentActiveInstanceId } = ctx.instanceManager;

  const onWindowMessage = event => {
    if (event.source === window) return;
    const raw = event.data;
    if (!isHandshakePacket(raw) || raw.data.step !== HANDSHAKE_STEPS.SYN) return;
    const data = raw.data;

    const sessionId = data.sessionId || generateInstanceId('sess');
    const payload = data.payload && typeof data.payload === 'object' ? data.payload : {};
    const iframeEl = findIframeBySource(ctx, event.source);
    const instanceId = resolvePreAssignedId(iframeEl, iframeToAssignedIdMap) || data.instanceId || generateInstanceId();
    const iframeLoc = payload.location || '';
    const iframeOrigin = event.origin && event.origin !== 'null' ? event.origin : payload.origin || '*';

    const synLog = logger.scope('handshake');
    synLog.log(`Parent received SYN (Handshake v5) from ${iframeOrigin}`, { instanceId, sessionId });

    if (iframeEl && instanceId) {
      assignedIframeIdMap.set(instanceId, iframeEl);
      iframeToAssignedIdMap.set(iframeEl, instanceId);
      if (iframeEl.id && iframeEl.id !== instanceId) {
        assignedIframeIdMap.set(iframeEl.id, iframeEl);
      }
    }

    if (iframeEl && ctx.blacklistedIframes.has(iframeEl)) {
      synLog.warn(`Dropped SYN from blacklisted iframe element: ${instanceId}`);
      return;
    }
    if (event.source && ctx.blacklistedSources.has(event.source)) {
      synLog.warn(`Dropped SYN from blacklisted window source: ${instanceId}`);
      return;
    }

    if (event.source && typeof event.source === 'object') {
      try {
        ctx.sourceWindowToInstanceMap.set(event.source, instanceId);
      } catch {}
    }

    const existingInst = instances.get(instanceId);
    if (existingInst && existingInst.sessionId === sessionId && existingInst.transportState === ctx.TRANSPORT_STATE.CONNECTED) {
      synLog.log(`Instance '${instanceId}' already connected with sessionId '${sessionId}'. Re-handshake skipped.`);
      return;
    }

    const completeSynAck = () => {
      if (existingInst?.port) {
        try {
          existingInst.port.close();
        } catch {}
      }

      const channel = new MessageChannel();
      setupPort(ctx, {
        instanceId,
        port: channel.port1,
        initialLocation: iframeLoc,
        initialOrigin: iframeOrigin,
        iframeEl,
        initialTransportState: ctx.TRANSPORT_STATE.CONNECTING,
        sessionId,
      });

      const inst = instances.get(instanceId);
      if (inst) {
        inst.authenticated = false;
        inst.sessionId = sessionId;
        setCurrentActiveInstanceId(instanceId);
        inst.hasMedia = Boolean(payload.hasMedia);
        if (payload.state) inst.state = payload.state;
        if (payload.mediaType) inst.mediaType = payload.mediaType;
        if (payload.capabilities) inst.capabilities = payload.capabilities;
        inst.lastSeen = Date.now();
      }

      const synAckPacket = createHandshakePacket({
        step: HANDSHAKE_STEPS.SYN_ACK,
        sessionId,
        instanceId,
        payload: { allowed: true, parentOrigin: location.origin, config: { css: ctx.handshakeConfig.css || null, treatAlmostEndAsEnd: ctx.handshakeConfig.treatAlmostEndAsEnd } },
      });

      try {
        event.source.postMessage(synAckPacket, iframeOrigin && iframeOrigin !== 'null' ? iframeOrigin : '*', [channel.port2]);
        channel.port1.postMessage(packet.control('ping', { handshakeVerify: true }, instanceId));
      } catch (err) {
        synLog.warn('Failed to transfer MessagePort in SYN_ACK:', err);
      }
    };

    const rejectSyn = () => sendSynReject({ source: event.source, sessionId, instanceId, iframeOrigin });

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

    if (!ctx.isHelloInitiated()) {
      synLog.log(`Deferred SYN from ${iframeOrigin} until top window calls sremote.hello()`);
      const now = Date.now();
      for (const [sId, item] of ctx.pendingSynQueue.entries()) {
        if (item.timestamp && now - item.timestamp > 60000) ctx.pendingSynQueue.delete(sId);
      }
      ctx.pendingSynQueue.set(sessionId, { processSyn, completeSynAck, rejectSyn, timestamp: now });
      return;
    }

    processSyn();
  };

  function discover(targetWindow = null) {
    const discoverPacket = createHandshakePacket({
      step: HANDSHAKE_STEPS.DISCOVER,
      sessionId: generateInstanceId('disc'),
      payload: { parentOrigin: location.origin, config: { css: ctx.handshakeConfig.css || null, treatAlmostEndAsEnd: ctx.handshakeConfig.treatAlmostEndAsEnd } },
    });

    if (targetWindow && typeof targetWindow.postMessage === 'function') {
      try {
        targetWindow.postMessage(discoverPacket, '*');
      } catch {}
      return;
    }

    try {
      const iframes = document.querySelectorAll('iframe');
      for (let i = 0; i < iframes.length; i++) {
        try {
          iframes[i].contentWindow?.postMessage(discoverPacket, '*');
        } catch {}
      }
    } catch {}

    try {
      if (typeof window !== 'undefined' && window.frames) {
        for (let i = 0; i < window.frames.length; i++) {
          try {
            window.frames[i].postMessage(discoverPacket, '*');
          } catch {}
        }
      }
    } catch {}
  }

  function flushPendingSyns() {
    if (ctx.pendingSynQueue.size === 0) return;
    const synLog = logger.scope('handshake');
    synLog.log(`Flushing ${ctx.pendingSynQueue.size} pending SYN handshake(s) as hello() was called.`);
    const items = Array.from(ctx.pendingSynQueue.values());
    ctx.pendingSynQueue.clear();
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
    destroy: () => window.removeEventListener('message', onWindowMessage),
  };
}
