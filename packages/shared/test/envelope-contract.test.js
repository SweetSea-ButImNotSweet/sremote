import assert from 'node:assert/strict';
import test from 'node:test';
import { PACKET_TYPE, packet, ERROR_CODE, ok, fail, buildEventPayload, normalizeIngressEvent } from '../src/index.js';

test('PACKET_TYPE includes CONTROL and all packet builders round-trip cleanly', () => {
  assert.equal(PACKET_TYPE.CONTROL, 'CONTROL');

  const cmd = packet.cmd('currentTime', 42, { source: 'parent', instanceId: 'v1' }, 'cmd_1');
  assert.equal(cmd.type, PACKET_TYPE.COMMAND);
  assert.equal(cmd.action, 'seekTo', 'packet.cmd normalizes HTML5 alias to canonical SRemote ID');
  assert.deepEqual(cmd.payload, { value: 42 });

  const parsedCmd = packet.parse(cmd);
  assert.equal(parsedCmd?.type, PACKET_TYPE.COMMAND);
  assert.equal(parsedCmd?.action, 'seekTo');
  assert.deepEqual(parsedCmd?.payload, { value: 42 });

  const ackOk = packet.ack('cmd_1', ok(true, { state: { paused: false } }), { source: 'iframe', instanceId: 'v1' });
  const parsedAckOk = packet.parse(ackOk);
  assert.equal(parsedAckOk?.type, PACKET_TYPE.COMMAND_ACK);
  assert.equal(parsedAckOk?.payload.ok, true);
  assert.equal(parsedAckOk?.payload.error, null);

  const rpcErr = packet.rpcRes('rpc_1', fail(ERROR_CODE.METHOD_NOT_FOUND, 'RPC method missing'), { source: 'iframe', instanceId: 'v1' });
  const parsedRpcErr = packet.parse(rpcErr);
  assert.equal(parsedRpcErr?.type, PACKET_TYPE.RPC_RESPONSE);
  assert.equal(parsedRpcErr?.payload.ok, false);
  assert.equal(parsedRpcErr?.payload.error?.code, ERROR_CODE.METHOD_NOT_FOUND);
  assert.equal(parsedRpcErr?.payload.error?.message, 'RPC method missing');

  const ctrl = packet.control('disconnect', { reason: 'cleanup' }, { source: 'parent', instanceId: 'v1' });
  const parsedCtrl = packet.parse(ctrl);
  assert.equal(parsedCtrl?.type, PACKET_TYPE.CONTROL);
  assert.equal(parsedCtrl?.action, 'disconnect');
  assert.deepEqual(parsedCtrl?.payload, { reason: 'cleanup' });
});

test('packet.parse normalizes legacy ACK payload shapes and rejects bare non-envelope objects', () => {
  const legacyAckEnvelope = {
    id: 'cmd_9',
    type: PACKET_TYPE.COMMAND_ACK,
    action: 'command_ack',
    payload: { success: false, error: 'NO_MEDIA_FOUND', message: 'Missing element' },
    meta: { source: 'iframe', timestamp: Date.now() },
  };
  const parsed = packet.parse(legacyAckEnvelope);
  assert.equal(parsed?.payload.ok, false);
  assert.equal(parsed?.payload.error?.code, 'NO_MEDIA_FOUND');
  assert.equal(parsed?.payload.error?.message, 'Missing element');

  assert.equal(packet.parse({ type: 'sremote:play', value: 1 }), null, 'Legacy flat packets are no longer accepted');
});

test('buildEventPayload and normalizeIngressEvent preserve provenance metadata', () => {
  const base = buildEventPayload('play', { instanceId: 'v1', source: 'dom' });
  const { canonicalEvent, payload } = normalizeIngressEvent('playing', base, { sourceDialect: 'html5' });
  assert.equal(canonicalEvent, 'playing');
  assert.equal(typeof payload.eventId, 'number');
  assert.equal(payload.canonicalEvent, 'playing');
  assert.equal(payload.sourceDialect, 'html5');
});
