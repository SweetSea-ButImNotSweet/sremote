import assert from 'node:assert/strict';
import test from 'node:test';
import { toEvent } from '../src/internal.js';
import { createHandshakePacket, ERROR_CODE, fail, isHandshakePacket, ok, PACKET_TYPE, packet, toCommand } from '../src/public.js';

test('flat WirePacket builders round-trip cleanly', () => {
  const cmd = packet.command('currentTime', 42, { id: 'cmd_1', target: 'v1', source: 'parent' });
  assert.equal(cmd.type, PACKET_TYPE.COMMAND);
  assert.equal(cmd.data.action, 'seekTo', 'packet.command normalizes alias to canonical action');
  assert.equal(cmd.data.value, 42);
  assert.equal(cmd.data.target, 'v1');
  assert.equal(cmd.data.source, 'parent');

  const parsedCmd = packet.parse(cmd);
  assert.deepEqual(parsedCmd, cmd);

  const directCmd = toCommand({ id: 'cmd_2', action: 'volume', value: 0.5, target: 'v1', source: 'sdk' });
  assert.deepEqual(directCmd, { id: 'cmd_2', action: 'volume', value: 0.5, target: 'v1', source: 'sdk' });

  const ackOk = packet.ack('cmd_1', ok(true, { state: { paused: false } }), { instanceId: 'v1' });
  const parsedAckOk = packet.parse(ackOk);
  assert.equal(parsedAckOk?.type, PACKET_TYPE.ACK);
  assert.equal(parsedAckOk?.data.id, 'cmd_1');
  assert.equal(parsedAckOk?.data.ok, true);
  assert.equal(parsedAckOk?.data.error, null);

  const ackErr = packet.ack('cmd_css_1', fail(ERROR_CODE.METHOD_NOT_FOUND, 'Method missing'), { action: 'setIframeCSS' });
  const parsedAckErr = packet.parse(ackErr);
  assert.equal(parsedAckErr?.type, PACKET_TYPE.ACK);
  assert.equal(parsedAckErr?.data.ok, false);
  assert.equal(parsedAckErr?.data.error?.code, ERROR_CODE.METHOD_NOT_FOUND);

  const ctrl = packet.control('disconnect', { reason: 'cleanup' }, 'v1');
  assert.deepEqual(packet.parse(ctrl), ctrl);

  const ev = toEvent('playing', { instanceId: 'v1', source: 'dom' });
  const evPkt = packet.event(ev);
  assert.deepEqual(packet.parse(evPkt), evPkt);
});

test('Handshake emits flat WirePacket without protocol/version', () => {
  const hs = createHandshakePacket({ step: 'SYN', sessionId: 's1', instanceId: 'v1', payload: { hasMedia: true } });
  assert.deepEqual(hs, { type: 'HANDSHAKE', data: { step: 'SYN', sessionId: 's1', instanceId: 'v1', payload: { hasMedia: true } } });
  assert.equal('protocol' in hs.data, false);
  assert.equal('version' in hs.data, false);
  assert.equal(isHandshakePacket(hs), true);
  assert.deepEqual(packet.parse(hs), hs);
});

test('packet.parse strictly rejects legacy envelopes and flat non-WirePacket objects', () => {
  const legacyEnvelope = {
    id: 'cmd_9',
    type: PACKET_TYPE.ACK,
    action: 'ack',
    payload: fail(ERROR_CODE.NO_MEDIA_FOUND, 'Missing element'),
    meta: { source: 'iframe', timestamp: Date.now() },
  };
  assert.equal(packet.parse(legacyEnvelope), null);
  assert.equal(packet.parse({ type: 'sremote:play', value: 1 }), null);
  assert.equal(isHandshakePacket({ protocol: 'sremote', version: 5, type: 'HANDSHAKE', step: 'SYN', sessionId: 's1' }), false);
});

test('toEvent creates clean canonical internal events without leaking dialect', () => {
  const ev = toEvent('playing', { instanceId: 'v1', source: 'dom' });
  assert.equal(ev.event, 'playing');
  assert.equal(typeof ev.eventId, 'number');
  assert.equal(ev.causedBy, null);
  assert.equal('sourceDialect' in ev, false);
  assert.equal('canonicalEvent' in ev, false);
});
