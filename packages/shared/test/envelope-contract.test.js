import assert from 'node:assert/strict';
import test from 'node:test';
import { buildEventPayload, ERROR_CODE, fail, normalizeIngressEvent, ok, PACKET_TYPE, packet } from '../src/index.js';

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
  assert.equal(parsedAckOk?.type, PACKET_TYPE.ACK);
  assert.equal(parsedAckOk?.payload.ok, true);
  assert.equal(parsedAckOk?.payload.error, null);

  const cmdCss = packet.cmd('setIframeCSS', { css: 'body { color: red; }' }, { source: 'parent', instanceId: 'v1' }, 'cmd_css_1');
  const parsedCss = packet.parse(cmdCss);
  assert.equal(parsedCss?.type, PACKET_TYPE.COMMAND);
  assert.equal(parsedCss?.action, 'setIframeCSS');
  assert.deepEqual(parsedCss?.payload, { css: 'body { color: red; }' });

  const ackErr = packet.ack('cmd_css_1', fail(ERROR_CODE.METHOD_NOT_FOUND, 'Method missing'), { source: 'iframe', instanceId: 'v1' });
  const parsedAckErr = packet.parse(ackErr);
  assert.equal(parsedAckErr?.type, PACKET_TYPE.ACK);
  assert.equal(parsedAckErr?.payload.ok, false);
  assert.equal(parsedAckErr?.payload.error?.code, ERROR_CODE.METHOD_NOT_FOUND);
  assert.equal(parsedAckErr?.payload.error?.message, 'Method missing');

  const ctrl = packet.control('disconnect', { reason: 'cleanup' }, { source: 'parent', instanceId: 'v1' });
  const parsedCtrl = packet.parse(ctrl);
  assert.equal(parsedCtrl?.type, PACKET_TYPE.CONTROL);
  assert.equal(parsedCtrl?.action, 'disconnect');
  assert.deepEqual(parsedCtrl?.payload, { reason: 'cleanup' });
});

test('packet.parse enforces strict ActionResult on ACK payloads and rejects bare non-envelope objects', () => {
  const strictAckEnvelope = {
    id: 'cmd_9',
    type: PACKET_TYPE.ACK,
    action: 'ack',
    payload: fail(ERROR_CODE.NO_MEDIA_FOUND, 'Missing element'),
    meta: { source: 'iframe', timestamp: Date.now() },
  };
  const parsed = packet.parse(strictAckEnvelope);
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
