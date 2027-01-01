/**
 * Flat WirePacket Protocol Contract (SRemote v6)
 *
 * Single uniform shape across MessagePort and postMessage:
 *   { type: 'COMMAND' | 'ACK' | 'EVENT' | 'CONTROL' | 'HANDSHAKE', data }
 */

import { resolveActionId } from '../actions/registry.js';
import { isHandshakePacket } from './handshake-contract.js';
import { toActionResult } from './result.js';

export const PACKET_TYPE = Object.freeze({ COMMAND: 'COMMAND', ACK: 'ACK', EVENT: 'EVENT', CONTROL: 'CONTROL', HANDSHAKE: 'HANDSHAKE' });

let seq = 0;

function nextId() {
  seq = (seq + 1) & 0x7fffffff;
  return `pkt_${Date.now().toString(36)}_${seq.toString(36)}`;
}

/**
 * Normalizes an input command into a pure, serializable `SRemoteCommand`.
 * Accepts either `(action, value, options)` or a ready command object as the first argument.
 */
export function toCommand(actionOrCommand, value = undefined, options = {}) {
  if (actionOrCommand && typeof actionOrCommand === 'object') {
    const rawAction = String(actionOrCommand.action || '').trim();
    const action = resolveActionId(rawAction) || rawAction;
    return {
      id: actionOrCommand.id ?? null,
      action,
      ...(actionOrCommand.value !== undefined ? { value: actionOrCommand.value } : {}),
      target: actionOrCommand.target ?? null,
      source: actionOrCommand.source || 'programmatic',
    };
  }

  const rawAction = String(actionOrCommand || '').trim();
  const action = resolveActionId(rawAction) || rawAction;
  const id = options?.id ?? nextId();
  return { id, action, ...(value !== undefined ? { value } : {}), target: options?.target ?? null, source: options?.source || 'programmatic' };
}

function commandPacket(actionOrCommand, value = undefined, options = {}) {
  return { type: PACKET_TYPE.COMMAND, data: toCommand(actionOrCommand, value, options) };
}

function ackPacket(commandId, result, extra = {}) {
  const normalized = toActionResult(result, { id: commandId ?? null, ...extra });
  if (normalized.id === undefined) normalized.id = commandId ?? null;
  return { type: PACKET_TYPE.ACK, data: normalized };
}

function eventPacket(event) {
  return { type: PACKET_TYPE.EVENT, data: event };
}

function controlPacket(action, payload = null, instanceId = null) {
  return {
    type: PACKET_TYPE.CONTROL,
    data: { action: String(action || '').trim(), ...(payload !== null && payload !== undefined ? { payload } : {}), ...(instanceId ? { instanceId } : {}) },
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
    return { type, data: toCommand(raw.data) };
  }

  if (type === PACKET_TYPE.ACK) {
    const result = toActionResult(raw.data);
    if (raw.data.id !== undefined) result.id = raw.data.id;
    return { type, data: result };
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

export const packet = { command: commandPacket, ack: ackPacket, control: controlPacket, event: eventPacket, parse: parsePacket };
