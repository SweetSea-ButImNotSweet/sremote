import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTION_MATRIX, ConnectionStateMachine, dom, TransportState } from '../packages/shared/src/internal.js';
import { actions, ERROR_CODE } from '../packages/shared/src/public.js';
import { resolveProviderFromUrl } from '../packages/ready2use/src/core/url-resolver.js';

test('v6: ACTION_MATRIX.fullscreen.eventsToEmit emits fullscreen:false on exit', async () => {
  const adapter = {
    async fullscreen(enable) {
      return Boolean(enable);
    },
  };
  const origDoc = globalThis.document;
  globalThis.document = { fullscreenElement: {} };
  try {
    const res = await ACTION_MATRIX.fullscreen.executeAdapter(adapter, false);
    assert.equal(res.handled, true);
    assert.equal(res.fullscreen, false);
    const events = ACTION_MATRIX.fullscreen.eventsToEmit(res);
    assert.deepEqual(events, [{ event: 'fullscreenchange', payload: { fullscreen: false } }]);
  } finally {
    globalThis.document = origDoc;
  }
});

test('v6: ConnectionStateMachine enforces valid transport and media transitions', () => {
  const stateMachine = new ConnectionStateMachine({ transportState: TransportState.CONNECTED });
  assert.equal(stateMachine.state.isConnected, true);
  assert.equal(stateMachine.state.isReady, false);

  assert.equal(stateMachine.transitionMedia('READY'), true);
  assert.equal(stateMachine.state.isReady, true);

  assert.equal(stateMachine.transitionTransport(TransportState.TERMINATED), true);
  assert.equal(stateMachine.transportState, TransportState.TERMINATED);
  assert.equal(stateMachine.transitionTransport(TransportState.CONNECTED), false);
});

test('v6: dom.claimAdapter and dom.getAdapterClaim share consistent AdapterClaim shape', () => {
  const element = {};
  const adapter = { play() {} };
  dom.claimAdapter(element, adapter);
  assert.deepEqual(dom.getAdapterClaim(element), { adapter });
});

test('v6: actions.runMediaSession executes play, seek, seekTo, and toggle cleanly', async () => {
  const calls = [];
  const mockMs = {
    playbackState: 'paused',
    invoke(action, details) {
      calls.push({ action, details });
      return true;
    },
  };
  const r1 = await actions.runMediaSession(mockMs, 'toggle');
  assert.equal(r1.ok, true);
  assert.equal(calls[0].action, 'play');

  const r2 = await actions.runMediaSession(mockMs, 'seek', -10);
  assert.equal(r2.ok, true);
  assert.deepEqual(calls[1], { action: 'seekbackward', details: { seekOffset: 10 } });

  const r3 = await actions.runMediaSession(mockMs, 'seekTo', 42);
  assert.equal(r3.ok, true);
  assert.deepEqual(calls[2], { action: 'seekto', details: { seekTime: 42 } });

  const r4 = await actions.runMediaSession(mockMs, 'volume', 0.5);
  assert.equal(r4.ok, false);
  assert.equal(r4.error?.code, ERROR_CODE.UNSUPPORTED_ACTION);
});

test('v6: url-resolver parseTimeParam returns undefined for invalid strings instead of 0', () => {
  const res = resolveProviderFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=invalid');
  assert.equal(res?.options?.startTime, undefined);

  const valid = resolveProviderFromUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m30s');
  assert.equal(valid?.options?.startTime, 90);
});

test('v6: actions.run("load") accepts { src } on native media and provider objects on adapters', async () => {
  let loadedUrl = null;
  const mockVideo = {
    src: '',
    load() {
      loadedUrl = this.src;
    },
  };
  const nativeLoad = await actions.run(mockVideo, { action: 'load', value: { src: 'https://example.com/video.mp4' } });
  assert.equal(nativeLoad.ok, true);
  assert.equal(loadedUrl, 'https://example.com/video.mp4');

  let adapterLoaded = null;
  const mockAdapter = {
    play() {},
    pause() {},
    load(source) {
      adapterLoaded = source;
    },
  };
  const adapterLoad = await actions.run(mockAdapter, { action: 'load', value: { playbackId: 'mux_123' } });
  assert.equal(adapterLoad.ok, true);
  assert.deepEqual(adapterLoaded, { playbackId: 'mux_123' });
});

test('v6: sdk fails queued and subsequent commands immediately with NOT_CONNECTED when scanDOM=false times out', async () => {
  const { createSRemote } = await import('../packages/sdk/dist/index.mjs');
  const prevWindow = globalThis.window;
  delete globalThis.window;
  try {
    const client = createSRemote({ scanDOM: false, timeout: 30, queueTimeout: 5000, lenient: true });
    const start = Date.now();
    const queuedResult = await client.select().play();
    const elapsed = Date.now() - start;

    assert.equal(queuedResult.ok, false);
    assert.equal(queuedResult.error?.code, ERROR_CODE.NOT_CONNECTED);
    assert.ok(elapsed < 1000, `Expected immediate NOT_CONNECTED fail, took ${elapsed}ms`);

    const postTimeoutResult = await client.select().pause();
    assert.equal(postTimeoutResult.ok, false);
    assert.equal(postTimeoutResult.error?.code, ERROR_CODE.NOT_CONNECTED);
    client.destroy();
  } finally {
    if (prevWindow !== undefined) globalThis.window = prevWindow;
  }
});
