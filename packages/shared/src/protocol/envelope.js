/**
 * Flat WirePacket Protocol Contract (SRemote v6)
 *
 * Single uniform shape across MessagePort and postMessage:
 *   { type: 'COMMAND' | 'ACK' | 'EVENT' | 'CONTROL' | 'HANDSHAKE', data }
 */

import { resolveActionId } from '../actions/registry.js';
import { isHandshakePacket } from './handshake-contract.js';
import { ensureActionResult } from './result.js';

export const PACKET_TYPE = Object.freeze({
  COMMAND: 'COMMAND',
  ACK: 'ACK',
  EVENT: 'EVENT',
  CONTROL: 'CONTROL',
  HANDSHAKE: 'HANDSHAKE',
});

let seq = 0;

function nextId() {
  seq = (seq + 1) & 0x7fffffff;
  return `pkt_${Date.now().toString(36)}_${seq.toString(36)}`;
}

/**
 * Normalizes an input command into a pure, serializable `SRemoteCommand`.
 * Accepts either `(action, value, opts)` or a ready command object as the first argument.
 */
export function toCmd(actionOrCmd, value = undefined, opts = {}) {
  if (actionOrCmd && typeof actionOrCmd === 'object') {
    const rawAction = String(actionOrCmd.action || '').trim();
    const action = resolveActionId(rawAction) || rawAction;
    return {
      id: actionOrCmd.id ?? null,
      action,
      ...(actionOrCmd.value !== undefined ? { value: actionOrCmd.value } : {}),
      target: actionOrCmd.target ?? null,
      source: actionOrCmd.source || 'programmatic',
    };
  }

  const rawAction = String(actionOrCmd || '').trim();
  const action = resolveActionId(rawAction) || rawAction;
  const id = opts?.id ?? nextId();
  return {
    id,
    action,
    ...(value !== undefined ? { value } : {}),
    target: opts?.target ?? null,
    source: opts?.source || 'programmatic',
  };
}

function cmdPacket(actionOrCmd, value = undefined, opts = {}) {
  return { type: PACKET_TYPE.COMMAND, data: toCmd(actionOrCmd, value, opts) };
}

function ackPacket(cmdId, result, extra = {}) {
  const normalized = ensureActionResult(result, { id: cmdId ?? null, ...extra });
  if (normalized.id === undefined) normalized.id = cmdId ?? null;
  return { type: PACKET_TYPE.ACK, data: normalized };
}

function eventPacket(ev) {
  return { type: PACKET_TYPE.EVENT, data: ev };
}

function controlPacket(action, payload = null, instanceId = null) {
  return {
    type: PACKET_TYPE.CONTROL,
    data: {
      action: String(action || '').trim(),
      ...(payload !== null && payload !== undefined ? { payload } : {}),
      ...(instanceId ? { instanceId } : {}),
    },
  };
}

/**
 * Validates a flat `{ type, data }` `WirePacket`.
 * Strictly rejects legacy `{ id, type, action, payload, meta }` envelopes.
 *
 * @param {*} raw
 * @returns {Object|null}
 */
function parsePacket(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.type !== 'string' || !('data' in raw)) {
    return null;
  }

  const type = raw.type.toUpperCase();
  if (!PACKET_TYPE[type] || !raw.data || typeof raw.data !== 'object') {
    return null;
  }

  if (type === PACKET_TYPE.HANDSHAKE) {
    return isHandshakePacket({ type, data: raw.data }) ? { type, data: raw.data } : null;
  }

  if (type === PACKET_TYPE.COMMAND) {
    if (typeof raw.data.action !== 'string') return null;
    return { type, data: toCmd(raw.data) };
  }

  if (type === PACKET_TYPE.ACK) {
    const res = ensureActionResult(raw.data);
    if (raw.data.id !== undefined) res.id = raw.data.id;
    return { type, data: res };
  }

  if (type === PACKET_TYPE.EVENT) {
    if (typeof raw.data.event !== 'string') return null;
    return { type, data: raw.data };
  }

  if (type === PACKET_TYPE.CONTROL) {
    if (typeof raw.data.action !== 'string') return null;
    return { type, data: raw.data };
  }

  return null;
}

export const packet = { cmd: cmdPacket, ack: ackPacket, control: controlPacket, event: eventPacket, parse: parsePacket };
