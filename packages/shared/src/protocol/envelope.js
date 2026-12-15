/**
 * Micro-Kernel Protocol Envelope Contract & Utilities (SRemote v5)
 *
 * Provides an immutable envelope contract decoupling the physical transport
 * layer (MessagePort / postMessage) from application business logic:
 *   { id, type, action, payload, meta }
 */

import { isHandshakePacket } from './handshake-contract.js';
import { ensureActionResult } from './result.js';
import { resolveActionId } from '../actions/registry.js';

export const PACKET_TYPE = Object.freeze({
  RPC_REQUEST: 'RPC_REQUEST',
  RPC_RESPONSE: 'RPC_RESPONSE',
  COMMAND: 'COMMAND',
  COMMAND_ACK: 'COMMAND_ACK',
  EVENT: 'EVENT',
  HANDSHAKE: 'HANDSHAKE',
  HEARTBEAT: 'HEARTBEAT',
  CONTROL: 'CONTROL',
});

let packetCounter = 0;

function nextPacketId() {
  packetCounter = (packetCounter + 1) & 0x7fffffff;
  return `pkt_${Date.now().toString(36)}_${packetCounter.toString(36)}`;
}

function normalizePayloadByType(type, payload) {
  if (type === PACKET_TYPE.COMMAND) {
    if (payload && typeof payload === 'object' && 'value' in payload) {
      return payload;
    }
    return { value: payload !== undefined ? payload : null };
  }

  if (type === PACKET_TYPE.COMMAND_ACK || type === PACKET_TYPE.RPC_RESPONSE) {
    return ensureActionResult(payload);
  }

  return payload !== undefined ? payload : null;
}

/**
 * Generates an immutable, standardized protocol envelope.
 *
 * @param {Object} options
 * @param {string} options.type - PACKET_TYPE member
 * @param {string} options.action - Action or event name
 * @param {*} [options.payload=null] - Serialized data payload
 * @param {string|null} [options.id=null] - Optional unique packet ID (auto-generated if omitted)
 * @param {Object} [options.meta={}] - Metadata (source, timestamp, instanceId, etc.)
 * @param {boolean} [options.freeze=true] - Freeze returned envelope and metadata
 * @returns {Object} Standardized protocol envelope
 */
function createEnvelope({ type, action, payload = null, id = null, meta = {}, freeze = true }) {
  const normalizedType = String(type || PACKET_TYPE.EVENT).toUpperCase();
  const safeType = PACKET_TYPE[normalizedType] ? normalizedType : PACKET_TYPE.EVENT;
  const rawAction = String(action || '').trim();
  const normalizedAction = safeType === PACKET_TYPE.COMMAND ? resolveActionId(rawAction) || rawAction : rawAction;

  const envelope = {
    id: id || nextPacketId(),
    type: safeType,
    action: normalizedAction,
    payload,
    meta: { timestamp: Date.now(), source: meta.source || 'unknown', instanceId: meta.instanceId || null, ...meta },
  };

  return freeze ? Object.freeze({ ...envelope, meta: Object.freeze(envelope.meta) }) : envelope;
}

function createCmd(action, value = undefined, meta = {}, id = null) {
  return createEnvelope({ type: PACKET_TYPE.COMMAND, action, payload: { value }, meta, id });
}

function createAck(cmdId, result, meta = {}) {
  return createEnvelope({
    type: PACKET_TYPE.COMMAND_ACK,
    action: 'command_ack',
    id: cmdId,
    payload: ensureActionResult(result),
    meta,
  });
}

function createRpcReq(action, params = null, meta = {}, id = null) {
  return createEnvelope({ type: PACKET_TYPE.RPC_REQUEST, action, payload: params, meta, id });
}

function createRpcRes(rpcId, result, meta = {}) {
  return createEnvelope({
    type: PACKET_TYPE.RPC_RESPONSE,
    action: 'rpc_response',
    id: rpcId,
    payload: ensureActionResult(result),
    meta,
  });
}

function createControl(action, payload = null, meta = {}) {
  return createEnvelope({ type: PACKET_TYPE.CONTROL, action, payload, meta });
}

function createEvent(eventName, payload = null, meta = {}) {
  return createEnvelope({ type: PACKET_TYPE.EVENT, action: String(eventName || '').toLowerCase(), payload, meta });
}

/**
 * Validates and decodes an incoming SRemote envelope or v4 Handshake packet.
 *
 * @param {*} raw
 * @returns {Object|null} Standardized envelope or null if not an SRemote packet
 */
function parseEnvelope(raw) {
  if (!raw || typeof raw !== 'object') return null;

  // 1. Native Micro-Kernel Envelope
  if (typeof raw.type === 'string' && typeof raw.action === 'string' && raw.meta && typeof raw.meta === 'object') {
    const rawType = raw.type.toUpperCase();
    if (PACKET_TYPE[rawType]) {
      const action = rawType === PACKET_TYPE.COMMAND ? resolveActionId(raw.action) || raw.action : raw.action.toLowerCase();
      return {
        id: raw.id || nextPacketId(),
        type: rawType,
        action,
        payload: normalizePayloadByType(rawType, raw.payload),
        meta: raw.meta,
      };
    }
  }

  // 2. Handshake Protocol Packet
  if (isHandshakePacket(raw)) {
    return {
      id: raw.sessionId || `pkt_hs_${Date.now().toString(36)}`,
      type: PACKET_TYPE.HANDSHAKE,
      action: String(raw.step || '').toLowerCase(),
      payload: raw.payload || null,
      meta: { timestamp: Date.now(), source: raw.step === 'SYN' || raw.step === 'ACK' ? 'iframe' : 'parent', instanceId: raw.instanceId || null, rawHandshake: raw },
    };
  }

  return null;
}

/**
 * Unified protocol packet namespace.
 */
export const packet = {
  create: createEnvelope,
  parse: parseEnvelope,
  cmd: createCmd,
  ack: createAck,
  rpcReq: createRpcReq,
  rpcRes: createRpcRes,
  control: createControl,
  event: createEvent,
};
