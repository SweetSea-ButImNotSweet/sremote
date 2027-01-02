import * as ready2use from '../src/index.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  } else {
    passed++;
  }
}

console.log('=== [Ready2Use] Lifecycle Events & In-Place Swapper Unit Test ===\n');

// 1. Mock SRemote Client to capture lifecycle events
const capturedEvents = [];
const mockSRemoteClient = {
  adapters: {
    registered: new Map(),
    register(ad, id) {
      this.registered.set(id, ad);
    },
    unregister(id) {
      this.registered.delete(id);
    },
  },
  emit(event, payload) {
    capturedEvents.push({ event, payload });
  },
};

// 2. Mock Plain Object Providers for testing lifecycle and swapping
const audioState = { loadedSources: [], destroyed: false };
const audioProv = {
  name: 'mock-audio',
  async setup(options, { domKey }) {
    const attrs = new Map();
    const el = {
      tagName: 'DIV',
      id: `mock-${domKey}`,
      setAttribute(k, v) {
        attrs.set(k, v);
      },
      getAttribute(k) {
        return attrs.get(k);
      },
      style: { width: '100%', height: '100%' },
      removeAttribute() {},
    };
    return {
      player: { options },
      element: el,
      adapter: {
        name: 'mock-audio',
        load: source => {
          audioState.loadedSources.push(source);
        },
        play() {},
        pause() {},
        seekTo(t) {
          this.seekedTo = t;
        },
      },
      destroy: () => {
        audioState.destroyed = true;
      },
    };
  },
};

const videoState = { destroyed: false };
const videoProv = {
  name: 'mock-video',
  async setup(options, { domKey }) {
    const attrs = new Map();
    const el = {
      tagName: 'IFRAME',
      id: `mock-video-${domKey}`,
      setAttribute(k, v) {
        attrs.set(k, v);
      },
      getAttribute(k) {
        return attrs.get(k);
      },
      style: { width: '100%', height: '100%' },
      removeAttribute() {},
    };
    return {
      player: { options },
      element: el,
      adapter: { name: 'mock-video', play() {}, pause() {} },
      destroy: () => {
        videoState.destroyed = true;
      },
    };
  },
};

const errProv = {
  name: 'mock-error',
  async setup() {
    throw new Error('Simulated initialization failure');
  },
};

// Register mock providers in registry
ready2use.registerProvider(audioProv);
ready2use.registerProvider(videoProv);
ready2use.registerProvider(errProv);

// Mock Container
const mockContainer = {
  nodeType: 1,
  children: [],
  appendChild(child) {
    this.children.push(child);
  },
  innerHTML: '',
};

async function runTests() {
  console.log('1. Testing Lifecycle Events on Successful Mount:');
  capturedEvents.length = 0;

  const result1 = await ready2use.mount(mockContainer, audioProv, { sremote: mockSRemoteClient, tag: 'test_inst_1', id: 'song_abc' });

  assert(result1.name === 'mock-audio', 'Mount returned provider name');
  assert(typeof result1.swap === 'function', 'Mount result exposes swap() function');
  assert(typeof result1.remote?.swap === 'function', 'Remote controller exposes swap() function');

  const loadingEvt = capturedEvents.find(e => e.event === 'provider:loading');
  const readyEvt = capturedEvents.find(e => e.event === 'provider:ready');

  assert(Boolean(loadingEvt), 'provider:loading event was emitted');
  assert(loadingEvt?.payload?.provider === 'mock-audio', 'provider:loading has correct provider name');
  assert(Boolean(readyEvt), 'provider:ready event was emitted');
  assert(readyEvt?.payload?.target === result1.adapter, 'provider:ready has matching target');

  console.log('\n2. Testing Lifecycle Events on Failure:');
  capturedEvents.length = 0;
  let didCatch = false;
  try {
    await ready2use.mount(mockContainer, errProv, { sremote: mockSRemoteClient, tag: 'err_inst' });
  } catch {
    didCatch = true;
  }
  assert(didCatch === true, 'Failed initialization throws error');
  const errorEvt = capturedEvents.find(e => e.event === 'provider:error');
  assert(Boolean(errorEvt), 'provider:error event was emitted on failure');
  assert(errorEvt?.payload?.error?.message === 'Simulated initialization failure', 'provider:error carries diagnostic error message');

  console.log('\n3. Testing In-Place Media Swap (Same Platform Native Load):');
  capturedEvents.length = 0;

  await result1.swap({ provider: 'mock-audio', id: 'song_xyz', startTime: 15 });

  assert(audioState.loadedSources.includes('song_xyz'), 'Native load() was called with new id');
  assert(audioState.destroyed === false, 'Existing player was NOT destroyed on in-place swap');

  const swappedEvt = capturedEvents.find(e => e.event === 'provider:swapped');
  assert(Boolean(swappedEvt), 'provider:swapped event was emitted');
  assert(swappedEvt?.payload?.inPlace === true, 'inPlace flag is true for same platform');
  assert(Boolean(swappedEvt?.payload?.element), 'provider:swapped includes element on same platform');
  assert(Boolean(swappedEvt?.payload?.capabilities), 'provider:swapped includes capabilities on same platform');
  assert(
    capturedEvents.filter(e => e.event === 'provider:ready').length === 0,
    'provider:ready is NOT emitted on in-place native load() swap',
  );

  console.log('\n4. Testing Hot DOM Swap (Cross-Platform):');
  capturedEvents.length = 0;

  const result2 = await result1.swap({ provider: 'mock-video', id: 'clip_789' });

  assert(audioState.destroyed === true, 'Old provider player was destroyed on cross-platform swap');
  assert(result2.adapter.name === 'mock-video', 'New adapter is active');

  const crossSwapEvt = capturedEvents.find(e => e.event === 'provider:swapped');
  assert(Boolean(crossSwapEvt), 'provider:swapped event fired on cross swap');
  assert(crossSwapEvt?.payload?.inPlace === false, 'inPlace flag is false for cross-platform swap');
  assert(crossSwapEvt?.payload?.provider === 'mock-video', 'swapped payload reports new provider name');
  assert(Boolean(crossSwapEvt?.payload?.element), 'provider:swapped includes element on cross swap');
  assert(Boolean(crossSwapEvt?.payload?.capabilities), 'provider:swapped includes capabilities on cross swap');
  const hotSwapReadyEvents = capturedEvents.filter(e => e.event === 'provider:ready');
  assert(hotSwapReadyEvents.length === 1, 'provider:ready fires exactly once on Hot DOM Swap');
  assert(hotSwapReadyEvents[0]?.payload?.swap === true, 'Hot DOM Swap provider:ready includes swap: true');

  console.log('\n5. Testing Top-Level ready2use.create() and ready2use.mount():');
  const autoCreated = await ready2use.create({ provider: 'mock-audio', id: 'track_123' });
  assert(Boolean(autoCreated.element), 'ready2use.create({ provider }) created player element without container');
  assert(autoCreated.element.getAttribute('data-sremote-provider') === 'mock-audio', 'Target provider is mock-audio');

  const autoMounted = await ready2use.mount(mockContainer, { provider: 'mock-video', id: 'video_456' });
  assert(Boolean(autoMounted.element), 'ready2use.mount() mounted player into container');
  assert(autoMounted.element.getAttribute('data-sremote-provider') === 'mock-video', 'Mounted provider is mock-video');

  console.log('\n6. Testing Early Events Replay During setup():');
  const { createSRemote } = await import('@sremote/sdk');
  const earlyClient = createSRemote({ scanDOM: false });
  let receivedEarlyPlay = false;
  const unbindEarly = earlyClient.on('play', () => {
    receivedEarlyPlay = true;
  });
  await ready2use.create(
    {
      name: 'early-event-provider',
      setup(_options, context) {
        context.emit('play', { early: true });
        return {
          element: { tagName: 'DIV', style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } },
          adapter: { play() {}, pause() {} },
        };
      },
    },
    { sremote: earlyClient },
  );
  unbindEarly();
  earlyClient.destroy();
  assert(receivedEarlyPlay === true, 'Early events emitted during setup() are replayed after adapter registration');

  console.log('\n=== Summary ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
