import assert from 'node:assert/strict';
import test from 'node:test';
import { createPlayerJsAdapter } from '../packages/ready2use/src/core/playerjs-adapter.js';
import { getProvider, hasProvider, listProviders } from '../packages/ready2use/src/core/provider-registry.js';
import { resolveProviderFromUrl } from '../packages/ready2use/src/core/url-resolver.js';

function createMockWindow() {
  const listeners = new Map();
  return {
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchMessage(event) {
      const set = listeners.get('message');
      if (!set) return;
      for (const fn of set) fn(event);
    },
    listenerCount(type) {
      return listeners.get(type)?.size || 0;
    },
  };
}

test('playerjs-adapter handles handshake, queued commands, events, origin filtering, and cleanup', async () => {
  const prevWindow = globalThis.window;
  const mockWin = createMockWindow();
  globalThis.window = mockWin;

  const posted = [];
  const iframeWin = {
    postMessage(msg, targetOrigin) {
      posted.push({ msg: JSON.parse(msg), targetOrigin });
    },
  };
  const iframe = { contentWindow: iframeWin };

  try {
    const emitted = [];
    const { adapter, ready, destroy, sendMethod } = createPlayerJsAdapter(iframe, { originCheck: origin => origin === 'https://player.mediadelivery.net', readyTimeout: 500 });
    assert.equal(sendMethod, undefined, 'internal sendMethod should not be exposed');
    adapter.emit = (ev, payload) => emitted.push({ ev, payload });

    // Queue command before ready
    adapter.play();
    assert.equal(posted.length, 0, 'commands sent before ready should be queued');

    // Wrong origin must be ignored
    mockWin.dispatchMessage({
      source: iframeWin,
      origin: 'https://evil.example',
      data: JSON.stringify({ context: 'player.js', event: 'ready', value: { methods: ['play'], events: ['play'] } }),
    });
    assert.equal(posted.length, 0, 'untrusted origin messages must be ignored');

    // Valid ready handshake
    mockWin.dispatchMessage({
      source: iframeWin,
      origin: 'https://player.mediadelivery.net',
      data: JSON.stringify({
        context: 'player.js',
        event: 'ready',
        value: { methods: ['play', 'pause', 'setCurrentTime', 'setVolume', 'mute', 'unmute'], events: ['play', 'pause', 'ended', 'timeupdate'] },
      }),
    });

    const isReady = await ready;
    assert.equal(isReady, true);
    assert.equal(adapter.supports('method', 'play'), true);
    assert.equal(adapter.supports('method', 'unknownMethod'), false);

    // Subscriptions + queued play should be sent
    const methodsSent = posted.map(p => p.msg.method);
    assert.ok(methodsSent.includes('addEventListener'));
    assert.ok(methodsSent.includes('play'));

    // Volume converts 0..1 -> 0..100
    adapter.setVolume(0.45);
    const volMsg = posted.findLast(p => p.msg.method === 'setVolume');
    assert.equal(volMsg.msg.value, 45);
    assert.equal(adapter.getVolume(), 0.45);

    // Mute / unmute
    adapter.setMuted(true);
    assert.equal(adapter.getMuted(), true);
    assert.equal(adapter.getVolume(), 0);
    assert.equal(posted.at(-1).msg.method, 'mute');

    adapter.setMuted(false);
    assert.equal(adapter.getMuted(), false);
    assert.equal(adapter.getVolume(), 0.45);
    assert.equal(posted.at(-1).msg.method, 'unmute');

    // Plain object event payload (e.g. Loom style)
    mockWin.dispatchMessage({ source: iframeWin, origin: 'https://player.mediadelivery.net', data: { context: 'player.js', event: 'play' } });
    assert.equal(adapter.paused(), false);

    mockWin.dispatchMessage({
      source: iframeWin,
      origin: 'https://player.mediadelivery.net',
      data: { context: 'player.js', event: 'timeupdate', value: { seconds: 12.5, duration: 120 } },
    });
    assert.equal(adapter.getCurrentTime(), 12.5);
    assert.equal(adapter.getDuration(), 120);

    mockWin.dispatchMessage({ source: iframeWin, origin: 'https://player.mediadelivery.net', data: { context: 'player.js', event: 'ended' } });
    assert.equal(adapter.paused(), true);
    assert.equal(adapter.getCurrentTime(), 120);

    assert.ok(emitted.some(e => e.ev === 'ready'));
    assert.ok(emitted.some(e => e.ev === 'play'));
    assert.ok(emitted.some(e => e.ev === 'timeupdate'));
    assert.ok(emitted.some(e => e.ev === 'ended'));

    // Cleanup removes message listener
    assert.equal(mockWin.listenerCount('message'), 1);
    destroy();
    assert.equal(mockWin.listenerCount('message'), 0);
  } finally {
    globalThis.window = prevWindow;
  }
});

test('All B2B providers (Batch 1 + Batch 2) are registered and marked experimental', () => {
  const names = listProviders();
  const b2bNames = ['mux', 'gumlet', 'bunnystream', 'bunny', 'loom', 'wistia', 'vidyard', 'apivideo', 'api.video', 'sproutvideo', 'vdocipher', 'kinescope'];
  for (const name of b2bNames) {
    assert.equal(hasProvider(name), true, `expected ${name} to be registered`);
    assert.ok(names.includes(name), `expected ${name} in listProviders()`);
    const provider = getProvider(name);
    assert.equal(typeof provider?.setup, 'function');
    assert.equal(provider?.experimental, true, `expected ${name} to be marked experimental: true`);
  }
  assert.equal(getProvider('bunny'), getProvider('bunnystream'));
  assert.equal(getProvider('api.video'), getProvider('apivideo'));
});

test('resolveProviderFromUrl resolves Batch 1 and Batch 2 B2B URLs', () => {
  const muxRes = resolveProviderFromUrl('https://player.mux.com/abc123XYZ?start-time=15');
  assert.equal(muxRes?.providerName, 'mux');
  assert.equal(muxRes?.options.id, 'abc123XYZ');
  assert.equal(muxRes?.options.startTime, 15);

  const gumletRes = resolveProviderFromUrl('https://play.gumlet.io/embed/asset_98765?t=30');
  assert.equal(gumletRes?.providerName, 'gumlet');
  assert.equal(gumletRes?.options.id, 'asset_98765');
  assert.equal(gumletRes?.options.startTime, 30);

  const bunnyRes = resolveProviderFromUrl('https://player.mediadelivery.net/play/12345/abcd-efgh?t=10');
  assert.equal(bunnyRes?.providerName, 'bunnystream');
  assert.equal(bunnyRes?.options.bunnystream_libraryId, '12345');
  assert.equal(bunnyRes?.options.id, 'abcd-efgh');
  assert.equal(bunnyRes?.options.startTime, 10);

  const loomRes = resolveProviderFromUrl('https://www.loom.com/share/feedbeef12345?t=20');
  assert.equal(loomRes?.providerName, 'loom');
  assert.equal(loomRes?.options.id, 'feedbeef12345');
  assert.equal(loomRes?.options.startTime, 20);

  const wistiaRes = resolveProviderFromUrl('https://fast.wistia.net/embed/iframe/abcde12345');
  assert.equal(wistiaRes?.providerName, 'wistia');
  assert.equal(wistiaRes?.options.id, 'abcde12345');

  const vidyardRes = resolveProviderFromUrl('https://share.vidyard.com/watch/xyz987654');
  assert.equal(vidyardRes?.providerName, 'vidyard');
  assert.equal(vidyardRes?.options.id, 'xyz987654');

  const apiVideoRes = resolveProviderFromUrl('https://embed.api.video/vod/vi54sj9dAakOHJXKrUycCQZp');
  assert.equal(apiVideoRes?.providerName, 'apivideo');
  assert.equal(apiVideoRes?.options.id, 'vi54sj9dAakOHJXKrUycCQZp');
  assert.equal(apiVideoRes?.options.isLive, false);

  const apiVideoLiveRes = resolveProviderFromUrl('https://embed.api.video/live/liLiveStream123');
  assert.equal(apiVideoLiveRes?.providerName, 'apivideo');
  assert.equal(apiVideoLiveRes?.options.id, 'liLiveStream123');
  assert.equal(apiVideoLiveRes?.options.isLive, true);

  const sproutRes = resolveProviderFromUrl('https://videos.sproutvideo.com/embed/vid123/tok456');
  assert.equal(sproutRes?.providerName, 'sproutvideo');
  assert.equal(sproutRes?.options.id, 'vid123');
  assert.equal(sproutRes?.options.sproutvideo_securityToken, 'tok456');

  const vdoRes = resolveProviderFromUrl('https://player.vdocipher.com/v2/?otp=MY_OTP&playbackInfo=MY_INFO');
  assert.equal(vdoRes?.providerName, 'vdocipher');
  assert.equal(vdoRes?.options.vdocipher_otp, 'MY_OTP');
  assert.equal(vdoRes?.options.vdocipher_playbackInfo, 'MY_INFO');

  const kinescopeRes = resolveProviderFromUrl('https://kinescope.io/embed/200123456');
  assert.equal(kinescopeRes?.providerName, 'kinescope');
  assert.equal(kinescopeRes?.options.id, '200123456');
});
