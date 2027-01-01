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

// 1. Audit Remote Proxy (powered by @sremote/sdk FluentInstance)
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
  getState() {
    return {
      paused,
      currentTime: currentOffset,
      volume: currentVolume,
      qualities: this.getQualities(),
      subtitles: this.getSubtitles(),
    };
  },
  capabilities: { play: true, pause: true, volume: true, seek: true },
};
const created = await ready2use.create({ name: 'test-mock', setup: () => ({ adapter: testAdapter }) }, { tag: 'audit-id', register: false });
const remote = created.remote;
assert(created.adapter === testAdapter, 'Created adapter matches');
assert(created.capabilities.play === true, 'Created capabilities match');

// Test Fluent Chaining & Thenable contract
await remote.play().seek(15).volume(0.6).pause();
assert(played === true, 'Fluent chained play() executed');
assert(currentOffset === 15, 'Fluent chained seek(15) executed');
assert(currentVolume === 0.6, 'Fluent chained volume(0.6) executed');
assert(paused === true, 'Fluent chained pause() executed');

// Test state.qualities/state.subtitles + tap(state) (v6.0.0 removed getQualities/getSubtitles fluent verbs)
let tappedQualities = null;
let tappedSubs = null;
paused = false;
await remote
  .tap(s => {
    tappedQualities = s?.qualities;
    tappedSubs = s?.subtitles;
  })
  .pause();
assert(Array.isArray(tappedQualities) && tappedQualities[0] === '1080p', 'tap() receives state.qualities mid-chain');
assert(Array.isArray(tappedSubs) && tappedSubs[0]?.id === 'vi', 'tap() receives state.subtitles mid-chain');
assert(Array.isArray(remote.state.qualities) && remote.state.qualities[0] === '1080p', 'Synchronous remote.state.qualities accessible');
assert(Array.isArray(remote.state.subtitles) && remote.state.subtitles[0]?.id === 'vi', 'Synchronous remote.state.subtitles accessible');
assert(paused === true, 'Chain continues after tap()');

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
const { remote: errorRemote } = await ready2use.create({ name: 'err-mock', setup: () => ({ adapter: failingAdapter }) }, { tag: 'err-id', register: false });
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
const { remote: lenientRemote } = await ready2use.create({ name: 'lenient-mock', setup: () => ({ adapter: lenientAdapter }) }, { tag: 'lenient-id', register: false });
await lenientRemote.lenient().seek(10).volume(0.5);
assert(lenientVolumeExecuted === true, '.lenient() skipped failing seek and executed volume(0.5)');

let lenientOptVolumeExecuted = false;
const { remote: lenientOptRemote } = await ready2use.create(
  {
    name: 'lenient-opt-mock',
    setup: () => ({
      adapter: {
        ...lenientAdapter,
        setVolume() {
          lenientOptVolumeExecuted = true;
        },
      },
    }),
  },
  { tag: 'lenient-id-opt', register: false, lenient: true },
);
await lenientOptRemote.seek(10).volume(0.5);
assert(lenientOptVolumeExecuted === true, 'ready2use.create(..., { lenient: true }) starts in lenient mode');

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
  'mux',
  'gumlet',
  'bunnystream',
  'loom',
  'wistia',
  'vidyard',
  'apivideo',
  'sproutvideo',
  'vdocipher',
  'kinescope',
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
    async setup(_opts, { domKey }) {
      const attrs = new Map();
      const el = {
        tagName: 'IFRAME',
        id: domKey,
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

  const res = await ready2use.create(sdklessProvider, { sremote: mockSdk, tag: 'sdkless-1' });
  assert(res.name === 'custom-sdkless', 'create() returns descriptor name');
  assert(res.adapter === null, 'SDK-less provider returns adapter: null');
  assert(res.capabilities.hasAdapter === false, 'SDK-less provider sets capabilities.hasAdapter = false');
  assert(registered === false, 'SDK-less provider skips sremoteClient.adapters.register()');
  assert(typeof res.remote?.play === 'function', 'SDK-less provider still returns remote proxy');

  // SDK-less provider with `name` tags the element via select(element).tag(name)
  let taggedTarget = null;
  let taggedName = null;
  const mockSdkTag = {
    adapters: { register() {}, unregister() {} },
    select(target) {
      return {
        tag(tagName) {
          taggedTarget = target;
          taggedName = tagName;
          return this;
        },
      };
    },
    emit() {},
  };
  const sdklessNamedRes = await ready2use.create(sdklessProvider, { sremote: mockSdkTag, name: 'sdkless-hero' });
  assert(taggedTarget === sdklessNamedRes.element && taggedName === 'sdkless-hero', 'SDK-less provider tags element with options.name');
}

// Adapter provider `name` auto-registers as `tag` (with `tag` taking precedence)
{
  const registerCalls = [];
  const mockSdk = {
    adapters: {
      register(adapter, opts) {
        registerCalls.push({ adapter, opts });
      },
      unregister() {},
    },
    emit() {},
  };
  const adapterProvider = {
    name: 'custom-adapter-provider',
    async setup(_opts, { domKey }) {
      const el = { tagName: 'DIV', id: domKey, setAttribute() {}, getAttribute() {}, hasAttribute() {} };
      return { element: el, adapter: { name: 'custom-adapter-provider', play() {}, pause() {} } };
    },
  };

  const namedRes = await ready2use.create(adapterProvider, { sremote: mockSdk, name: 'hero' });
  assert(namedRes.name === 'custom-adapter-provider', 'create() preserves provider descriptor name in result.name');
  assert(registerCalls[0]?.opts?.tag === 'hero', 'options.name auto-registers adapter with tag');

  await ready2use.create(adapterProvider, { sremote: mockSdk, name: 'Hero Display', tag: 'explicit-tag' });
  assert(registerCalls[1]?.opts?.tag === 'explicit-tag', 'explicit options.tag takes precedence over options.name');
}

console.log(`\n=== Summary ===`);
console.log(`Total checks passed: ${passed}`);
if (failed > 0) {
  console.error(`Total checks failed: ${failed}`);
  process.exit(1);
} else {
  console.log(`All ${providerKeys.length} providers and core utilities passed audit successfully! 🎉`);
}
