import { registerHooks } from 'node:module';
import { actions, captureMediaSnapshot, evaluateCapabilities, events, serializeTimeRanges, wrapAdapter } from '../src/index.js';

registerHooks({
  load(url, context, nextLoad) {
    if (url.includes('.css')) {
      return { shortCircuit: true, format: 'module', source: 'export default "";' };
    }
    return nextLoad(url, context);
  },
});

const { SRemoteClient } = await import('../../sdk/src/client.js');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  } else {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  }
}

function createMockTimeRanges(segments) {
  return {
    length: segments.length,
    start(i) {
      return segments[i][0];
    },
    end(i) {
      return segments[i][1];
    },
  };
}

function createMockMediaElement(overrides = {}) {
  const listeners = new Map();
  return {
    tagName: 'VIDEO',
    isConnected: true,
    paused: true,
    ended: false,
    currentTime: 12,
    duration: 120,
    volume: 0.8,
    muted: false,
    playbackRate: 1,
    readyState: 4,
    networkState: 1,
    videoWidth: 1920,
    videoHeight: 1080,
    buffered: createMockTimeRanges([
      [0, 30],
      [45, 75],
    ]),
    seekable: createMockTimeRanges([[0, 120]]),
    currentSrc: 'https://example.com/video.mp4',
    addEventListener(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
    },
    removeEventListener(evt, fn) {
      listeners.get(evt)?.delete(fn);
    },
    dispatchEvent(evt) {
      const name = typeof evt === 'string' ? evt : evt.type;
      const set = listeners.get(name);
      if (set) {
        for (const fn of set) fn(evt);
      }
      return true;
    },
    ...overrides,
  };
}

async function runTestSuite() {
  console.log('=== [SRemote v4.2 Deep Media Inspection & Advanced Playback Test Suite] ===\n');

  // 1. Multi-Segment Buffered & Seekable TimeRanges
  console.log('Test 1: Multi-segment TimeRanges parsing');
  const mockRanges = createMockTimeRanges([
    [0, 10.5],
    [25, 40.25],
    [60, 90],
  ]);
  const parsed = serializeTimeRanges(mockRanges);
  assert(parsed.length === 3, 'Parsed 3 buffered segments');
  assert(parsed[0].start === 0 && parsed[0].end === 10.5, 'First segment matches {start: 0, end: 10.5}');
  assert(parsed[1].start === 25 && parsed[1].end === 40.25, 'Second segment matches {start: 25, end: 40.25}');

  const videoEl = createMockMediaElement();
  const snap1 = captureMediaSnapshot(videoEl);
  assert(Array.isArray(snap1.bufferedRanges) && snap1.bufferedRanges.length === 2, 'Snapshot includes multi-segment bufferedRanges');
  assert(Array.isArray(snap1.seekableRanges) && snap1.seekableRanges.length === 1 && snap1.seekableRanges[0].end === 120, 'Snapshot includes seekableRanges');
  assert(snap1.buffered === 75, 'Legacy buffered scalar equals last segment end (75)');

  // 2. Video Frame Metrics & Dimension Sensing
  console.log('\nTest 2: Video Frame Metrics & Dimension Sensing');
  assert(snap1.videoWidth === 1920 && snap1.videoHeight === 1080, 'Snapshot captures videoWidth=1920 and videoHeight=1080');
  assert(snap1.aspectRatio === 1.7778, `Snapshot computes aspectRatio=${snap1.aspectRatio}`);

  const audioEl = createMockMediaElement({ tagName: 'AUDIO', videoWidth: 0, videoHeight: 0 });
  const audioSnap = captureMediaSnapshot(audioEl);
  assert(audioSnap.videoWidth === 0 && audioSnap.videoHeight === 0 && audioSnap.aspectRatio === null, 'Audio / 0x0 element yields aspectRatio=null');

  // 3. Deep Playback Diagnostics & Stall Sensing
  console.log('\nTest 3: Deep Playback Diagnostics & Stall Sensing');
  const emittedEvents = [];
  const diagEl = createMockMediaElement({ readyState: 2, networkState: 2 });
  const detach = events.bind(diagEl, (evtName, payload) => {
    emittedEvents.push({ evtName, payload });
  });

  diagEl.dispatchEvent({ type: 'waiting' });
  const snapWaiting = captureMediaSnapshot(diagEl);
  assert(snapWaiting.isBuffering === true && snapWaiting.networkState === 2 && snapWaiting.readyState === 2, 'waiting event sets isBuffering=true with readyState/networkState');

  diagEl.dispatchEvent({ type: 'stalled' });
  const snapStalled = captureMediaSnapshot(diagEl);
  assert(snapStalled.isStalled === true && snapStalled.isBuffering === true, 'stalled event sets isStalled=true');

  diagEl.readyState = 4;
  diagEl.networkState = 1;
  diagEl.dispatchEvent({ type: 'playing' });
  const snapPlaying = captureMediaSnapshot(diagEl);
  assert(snapPlaying.isBuffering === false && snapPlaying.isStalled === false, 'playing event clears isBuffering and isStalled');
  detach();

  // 4. Autoplay Policy Rejection (NotAllowedError)
  console.log('\nTest 4: Autoplay Policy Rejection (NotAllowedError)');
  let blockedEventFired = false;
  const blockedEl = createMockMediaElement({
    play() {
      const err = new Error('play() failed because the user did not interact with the document first.');
      err.name = 'NotAllowedError';
      return Promise.reject(err);
    },
  });
  blockedEl.addEventListener('autoplay:blocked', () => {
    blockedEventFired = true;
  });

  const playOutcome = await actions.run(blockedEl, { action: 'play' });
  const blockedSnap = captureMediaSnapshot(blockedEl);
  assert(playOutcome?.ok === false && playOutcome.error?.code === 'NOT_ALLOWED_ERROR', 'play() returns structured NOT_ALLOWED_ERROR on NotAllowedError');
  assert(playOutcome.autoplayBlocked === true && blockedSnap.autoplayBlocked === true, 'state.autoplayBlocked is set to true');
  assert(blockedEventFired === true, 'autoplay:blocked event is dispatched on the media element');

  // Adapter NotAllowedError propagation
  let adapterBlockedFired = false;
  const blockedAdapter = wrapAdapter({
    play() {
      const err = new Error('NotAllowedError from adapter');
      err.name = 'NotAllowedError';
      return Promise.reject(err);
    },
    emit(ev) {
      if (ev === 'autoplay:blocked') adapterBlockedFired = true;
    },
  });
  const adPlayRes = await actions.run(blockedAdapter, { action: 'play' });
  assert(
    adPlayRes?.ok === false && adPlayRes?.error?.code === 'NOT_ALLOWED_ERROR' && adapterBlockedFired === true,
    'Adapter NotAllowedError emits autoplay:blocked and returns NOT_ALLOWED_ERROR',
  );

  // 5. Cross-Origin Fullscreen Orchestration (Hybrid Parent-First)
  console.log('\nTest 5: Cross-Origin Fullscreen Orchestration');
  let fsRequestedOnIframe = false;
  let fsExitedOnDoc = false;
  const attrs = new Map();

  const mockIframe = {
    nodeType: 1,
    tagName: 'IFRAME',
    id: 'test-fs-iframe',
    getAttribute(k) {
      return attrs.get(k) ?? null;
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    hasAttribute(k) {
      return attrs.has(k);
    },
    async requestFullscreen() {
      fsRequestedOnIframe = true;
      globalThis.document.fullscreenElement = mockIframe;
    },
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  globalThis.window = globalThis;
  globalThis.window.addEventListener = globalThis.window.addEventListener || (() => {});
  globalThis.window.removeEventListener = globalThis.window.removeEventListener || (() => {});
  globalThis.window.dispatchEvent = globalThis.window.dispatchEvent || (() => true);
  globalThis.document = {
    fullscreenElement: null,
    fullscreenEnabled: true,
    querySelector(sel) {
      return sel === '#test-fs-iframe' || sel === '[data-sremote-id="test-fs-iframe"]' ? mockIframe : null;
    },
    getElementById(id) {
      return id === 'test-fs-iframe' ? mockIframe : null;
    },
    querySelectorAll() {
      return [];
    },
    async exitFullscreen() {
      fsExitedOnDoc = true;
      globalThis.document.fullscreenElement = null;
    },
    addEventListener() {},
    removeEventListener() {},
  };

  try {
    const client = new SRemoteClient({ fallbackToDom: true, timeout: 50 });
    await client.ready();

    const inst = client.select('#test-fs-iframe');
    await inst.fullscreen(true);
    assert(fsRequestedOnIframe === true, 'Hybrid orchestration calls requestFullscreen() directly on host <iframe>');
    assert(attrs.has('allowfullscreen') && (attrs.get('allow') || '').includes('fullscreen'), 'Automatically injects allowfullscreen & allow="fullscreen" on <iframe>');
    assert(inst.state.fullscreen === true, 'inst.state.fullscreen returns true while iframe is fullscreen');

    await inst.fullscreen(false);
    assert(fsExitedOnDoc === true && inst.state.fullscreen === false, 'fullscreen(false) exits document fullscreen and updates state.fullscreen');

    // Verify FluentInstance state.bufferedRanges / state.seekableRanges with adapter
    client.adapters.register(
      {
        getState: () => ({
          paused: false,
          currentTime: 10,
          duration: 100,
          volume: 1,
          muted: false,
          playbackRate: 1,
          bufferedRanges: [{ start: 0, end: 40 }],
          seekableRanges: [{ start: 0, end: 100 }],
          videoWidth: 1280,
          videoHeight: 720,
        }),
        play() {},
        pause() {},
        requestFullscreen() {},
        exitFullscreen() {},
      },
      'fs-adapter',
    );
    const adInst = client.select('fs-adapter');
    assert(adInst.state.bufferedRanges.length === 1 && adInst.state.bufferedRanges[0].end === 40, 'FluentInstance.state.bufferedRanges returns adapter bufferedRanges');
    assert(adInst.state.seekableRanges.length === 1 && adInst.state.seekableRanges[0].end === 100, 'FluentInstance.state.seekableRanges returns adapter seekableRanges');
    assert(adInst.state.aspectRatio === 1.7778, 'FluentInstance.state includes computed aspectRatio for adapter');
    assert(actions.can(client.adapters.get('fs-adapter'), 'requestFullscreen') === true, 'actions.can recognizes requestFullscreen on adapter');
    assert(evaluateCapabilities(client.adapters.get('fs-adapter')).fullscreen === true, 'evaluateCapabilities reports fullscreen=true');
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
  }

  console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

runTestSuite().catch(err => {
  console.error(err);
  process.exit(1);
});
