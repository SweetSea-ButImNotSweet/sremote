import { createRemoteProxy } from '../src/core/remote-proxy.js';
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

console.log('=== [Ready2Use] Sanity & Providers Audit Test ===\n');

// 1. Audit Remote Proxy
console.log('1. Checking Remote Proxy:');
let played = false;
let paused = false;
let currentVolume = 1;
let currentOffset = 0;
const testAdapter = {
  play() {
    played = true;
  },
  pause() {
    paused = true;
  },
  setVolume(v) {
    currentVolume = v;
  },
  getVolume() {
    return currentVolume;
  },
  seek(offset) {
    currentOffset += offset;
  },
  getCurrentTime() {
    return currentOffset;
  },
  getQualities() {
    return ['1080p', '720p'];
  },
  getSubtitles() {
    return [{ id: 'vi', label: 'Vietnamese' }];
  },
  capabilities: { play: true, pause: true, volume: true, seek: true },
};
const remote = createRemoteProxy(testAdapter, 'audit-id');
assert(remote.instanceId === 'audit-id', 'Remote instanceId matches');
assert(remote.capabilities.play === true, 'Remote capabilities proxy matches');

// Test Fluent Chaining & Thenable contract
await remote.play().seek(15).volume(0.6).pause();
assert(played === true, 'Fluent chained play() executed');
assert(currentOffset === 15, 'Fluent chained seek(15) executed');
assert(currentVolume === 0.6, 'Fluent chained volume(0.6) executed');
assert(paused === true, 'Fluent chained pause() executed');

// Test getQualities/getSubtitles fluent chaining + tap(state, lastResult)
const directQualities = await remote.getQualities();
assert(Array.isArray(directQualities) && directQualities[0] === '1080p', 'Direct awaited getQualities() returns qualities');
let chainedQualities = null;
let chainedSubs = null;
paused = false;
await remote
  .getQualities()
  .tap((_s, q) => {
    chainedQualities = q;
  })
  .getSubtitles()
  .tap((_s, s) => {
    chainedSubs = s;
  })
  .pause();
assert(Array.isArray(chainedQualities) && chainedQualities.length === 2, 'tap() receives getQualities() result mid-chain');
assert(Array.isArray(chainedSubs) && chainedSubs[0]?.id === 'vi', 'tap() receives getSubtitles() result mid-chain');
assert(paused === true, 'Chain continues after getQualities().tap().getSubtitles().tap()');

// Test Clean Fluent Chaining with .tap() and synchronous .state
let tappedState = null;
await remote
  .seek(5)
  .volume(0.9)
  .tap(s => {
    tappedState = s;
  });

assert(currentOffset === 20, 'Fluent chained seek(5) updated offset');
assert(currentVolume === 0.9, 'Fluent chained volume(0.9) updated volume');
assert(tappedState !== null, 'Fluent chained .tap(cb) received state snapshot');
assert(remote.state.paused === true, 'Synchronous remote.state.paused accessible');

// Test .catch() Error Boundary Recovery
let recoveredPlay = false;
const failingAdapter = {
  seek() {
    throw new Error('Seek failure');
  },
  play() {
    recoveredPlay = true;
  },
  capabilities: { play: true, seek: true },
};
const errorRemote = createRemoteProxy(failingAdapter, 'err-id');
await errorRemote.seek(10).catch().play();
assert(recoveredPlay === true, '.catch() swallowed error and recovered pipeline to play()');

// Test .lenient() Mode
let lenientVolumeExecuted = false;
const lenientAdapter = {
  seek() {
    throw new Error('Hardware seek unsupported');
  },
  setVolume() {
    lenientVolumeExecuted = true;
  },
  capabilities: { volume: true, seek: true },
};
const lenientRemote = createRemoteProxy(lenientAdapter, 'lenient-id');
await lenientRemote.lenient().seek(10).volume(0.5);
assert(lenientVolumeExecuted === true, '.lenient() skipped failing seek and executed volume(0.5)');

let lenientOptVolumeExecuted = false;
const lenientOptRemote = createRemoteProxy(
  {
    ...lenientAdapter,
    setVolume() {
      lenientOptVolumeExecuted = true;
    },
  },
  'lenient-id-opt',
  null,
  { lenient: true },
);
await lenientOptRemote.seek(10).volume(0.5);
assert(lenientOptVolumeExecuted === true, 'createRemoteProxy(..., { lenient: true }) starts in lenient mode');

// Test standalone FluentRemoteProxy wrapping adapter directly (never delegates to SDK client)
let directAdapterPlayed = false;
const directAdapter = {
  play() {
    directAdapterPlayed = true;
  },
  capabilities: { play: true },
};
const directRemote = createRemoteProxy(directAdapter, 'direct-id');
await directRemote.play();
assert(directRemote.instanceId === 'direct-id', 'FluentRemoteProxy exposes instanceId');
assert(directRemote.adapter === directAdapter, 'FluentRemoteProxy exposes underlying adapter');
assert(directAdapterPlayed === true, 'FluentRemoteProxy wraps adapter directly without SDK delegation');

console.log(`  ✓ Remote Proxy & Fluent Chaining verified\n`);

// 2. Audit all 22 providers
console.log('2. Auditing All Platform Providers:');

const providerKeys = [
  'youtube',
  'vimeo',
  'soundcloud',
  'dailymotion',
  'twitch',
  'mixcloud',
  'spotify',
  'tiktok',
  'niconico',
  'bilibili',
  'facebook',
  'twitter',
  'peertube',
  'rumble',
  'kick',
  'streamable',
  'odysee',
  'bandcamp',
  'instagram',
  'threads',
  'applemusic',
  'applemusickit',
];

for (const key of providerKeys) {
  const item = ready2use[key];
  if (!item) {
    assert(false, `Provider '${key}' is missing from index exports!`);
    continue;
  }

  assert(typeof item === 'object', `[${key}] is a plain object descriptor`);
  assert(typeof item.name === 'string' && item.name.length > 0, `[${key}] has a valid name ('${item?.name}')`);
  assert(typeof item.setup === 'function', `[${key}] implements setup(options, ctx)`);
  assert(ready2use.hasProvider(item.name), `[${key}] is registered in provider-registry under '${item.name}'`);
}

console.log('\n3. Auditing SDK-less & Custom Plain Object Providers:');

// Custom plain object provider with adapter: null (no JS SDK)
{
  let registered = false;
  const mockSdk = {
    adapters: {
      register() {
        registered = true;
      },
      unregister() {},
    },
    emit() {},
  };
  const sdklessProvider = {
    name: 'custom-sdkless',
    async setup(_opts, { instanceId }) {
      const attrs = new Map();
      const el = {
        tagName: 'IFRAME',
        id: instanceId,
        setAttribute(k, v) {
          attrs.set(k, v);
        },
        getAttribute(k) {
          return attrs.get(k);
        },
        hasAttribute(k) {
          return attrs.has(k);
        },
      };
      return { element: el, iframe: el, adapter: null };
    },
  };
  ready2use.registerProvider(sdklessProvider);
  assert(ready2use.hasProvider('custom-sdkless'), 'registerProvider(descriptor) registers by descriptor.name');

  const res = await ready2use.create(sdklessProvider, { sremote: mockSdk, instanceId: 'sdkless-1' });
  assert(res.name === 'custom-sdkless', 'create() returns descriptor name');
  assert(res.adapter === null, 'SDK-less provider returns adapter: null');
  assert(res.capabilities.hasAdapter === false, 'SDK-less provider sets capabilities.hasAdapter = false');
  assert(registered === false, 'SDK-less provider skips sremoteClient.adapters.register()');
  assert(typeof res.remote?.play === 'function', 'SDK-less provider still returns remote proxy');
}

console.log(`\n=== Summary ===`);
console.log(`Total checks passed: ${passed}`);
if (failed > 0) {
  console.error(`Total checks failed: ${failed}`);
  process.exit(1);
} else {
  console.log(`All ${providerKeys.length} providers and core utilities passed audit successfully! 🎉`);
}
