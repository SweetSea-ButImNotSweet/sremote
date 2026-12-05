import {
  EVENT_DIALECT_TABLE,
  normalizeDialect,
  resolveCanonicalEvents,
  toDialectEvent,
  captureMediaSnapshot,
  normalizeMediaSnapshot,
  actions,
  instance,
} from '../src/index.js';
import { createSRemote } from '../../sdk/dist/index.mjs';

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

async function runTests() {
  console.log('=== [SRemote v4.3 Tri-Dialect Events & Live Stream Test Suite] ===\n');

  // 1. Dialect Resolver & Full 15-Group Mapping Table
  console.log('Test 1: Tri-dialect event mapping table (15 groups)');
  assert(EVENT_DIALECT_TABLE.length === 15, 'EVENT_DIALECT_TABLE contains all 15 event groups');
  assert(normalizeDialect('VIVID') === 'vivid', 'normalizeDialect normalizes case');
  assert(normalizeDialect('unknown') === 'html5', 'normalizeDialect defaults invalid dialects to html5');

  for (const row of EVENT_DIALECT_TABLE) {
    const resolvedSRemote = resolveCanonicalEvents(row.sremote, 'sremote');
    const resolvedVivid = resolveCanonicalEvents(row.vivid, 'vivid');
    assert(
      JSON.stringify(resolvedSRemote) === JSON.stringify(row.html5),
      `sremote '${row.sremote}' resolves to [${row.html5.join(', ')}]`,
    );
    assert(
      JSON.stringify(resolvedVivid) === JSON.stringify(row.html5),
      `vivid '${row.vivid}' resolves to [${row.html5.join(', ')}]`,
    );
    for (const canonical of row.html5) {
      assert(toDialectEvent(canonical, 'sremote') === row.sremote, `toDialectEvent('${canonical}', 'sremote') === '${row.sremote}'`);
      assert(toDialectEvent(canonical, 'vivid') === row.vivid, `toDialectEvent('${canonical}', 'vivid') === '${row.vivid}'`);
    }
  }

  // 2. 'progress' Collision Guard
  console.log('\nTest 2: Collision guard for "progress"');
  assert(JSON.stringify(resolveCanonicalEvents('progress', 'html5')) === '["progress"]', "html5 'progress' -> ['progress']");
  assert(JSON.stringify(resolveCanonicalEvents('progress', 'vivid')) === '["progress"]', "vivid 'progress' -> ['progress']");
  assert(JSON.stringify(resolveCanonicalEvents('progress', 'sremote')) === '["timeupdate"]', "sremote 'progress' -> ['timeupdate']");
  assert(JSON.stringify(resolveCanonicalEvents('buffer:update', 'html5')) === '["progress"]', "zero-config 'buffer:update' -> ['progress']");
  assert(JSON.stringify(resolveCanonicalEvents('preload', 'html5')) === '["progress"]', "zero-config 'preload' -> ['progress']");

  // 3. Zero-Config Multi-Alias Dispatch & off() on SRemoteClient
  console.log('\nTest 3: SRemoteClient dialect dispatch, wildcard, and off() cleanup');
  const defaultClient = createSRemote({ fallbackToDom: false });
  let dropCount = 0;
  let lastDropPayload = null;
  const dropHandler = payload => {
    dropCount++;
    lastDropPayload = payload;
  };
  defaultClient.on('drop', dropHandler);
  defaultClient._dispatchClientEvent('play', { instanceId: 'yt_1', state: { paused: false } });
  defaultClient._dispatchClientEvent('playing', { instanceId: 'yt_1', state: { paused: false } });
  assert(dropCount === 2, 'Zero-config "drop" listener fired on both play and playing');
  assert(lastDropPayload?.event === 'drop' && lastDropPayload?.canonicalEvent === 'playing', 'Payload carries dialect event and canonicalEvent');

  defaultClient.off('drop', dropHandler);
  defaultClient._dispatchClientEvent('play', { instanceId: 'yt_1', state: { paused: false } });
  assert(dropCount === 2, 'off("drop", handler) cleanly removes all underlying canonical bindings');

  // 4. Configurable eventDialect ('vivid' and 'sremote') + wildcard
  console.log('\nTest 4: Configured eventDialect & wildcard emission');
  const vividClient = createSRemote({ fallbackToDom: false, eventDialect: 'vivid' });
  let starEvents = [];
  vividClient.on('*', payload => starEvents.push(payload));
  vividClient._dispatchClientEvent('timeupdate', { instanceId: 'v1' });
  vividClient._dispatchClientEvent('waiting', { instanceId: 'v1' });
  assert(starEvents[0]?.event === 'beat' && starEvents[0]?.canonicalEvent === 'timeupdate', 'Vivid wildcard translates timeupdate -> beat');
  assert(starEvents[1]?.event === 'catch-breath' && starEvents[1]?.canonicalEvent === 'waiting', 'Vivid wildcard translates waiting -> catch-breath');

  const sremoteClient = createSRemote({ fallbackToDom: false, eventDialect: 'sremote' });
  let semanticProgressCount = 0;
  sremoteClient.on('progress', () => semanticProgressCount++);
  sremoteClient._dispatchClientEvent('progress', { instanceId: 's1' }); // network buffer progress should NOT trigger sremote 'progress'
  assert(semanticProgressCount === 0, "sremote dialect ignores network 'progress' on 'progress' listener");
  sremoteClient._dispatchClientEvent('timeupdate', { instanceId: 's1' });
  assert(semanticProgressCount === 1, "sremote dialect triggers 'progress' listener on 'timeupdate'");

  // 5. InstanceManager zero-config dialect support
  console.log('\nTest 5: InstanceManager zero-config dialect support');
  const mgr = instance.createManager();
  let mgrCatchBreath = 0;
  const mgrHandler = () => mgrCatchBreath++;
  mgr.on('catch-breath', mgrHandler);
  mgr.emitGlobalEvent('stalled', { instanceId: 'im_1' });
  assert(mgrCatchBreath === 1, 'InstanceManager receives "catch-breath" when "stalled" is emitted');
  mgr.off('catch-breath', mgrHandler);
  mgr.emitGlobalEvent('waiting', { instanceId: 'im_1' });
  assert(mgrCatchBreath === 1, 'InstanceManager off("catch-breath") cleans up listener');

  // 6. Live Stream Detection in Snapshot
  console.log('\nTest 6: Live stream detection in captureMediaSnapshot & normalizeMediaSnapshot');
  const liveMediaEl = {
    paused: false,
    ended: false,
    currentTime: 125.4,
    duration: Infinity,
    volume: 1,
    muted: false,
    playbackRate: 1,
    readyState: 4,
    networkState: 2,
    buffered: createMockTimeRanges([[100, 140]]),
    seekable: createMockTimeRanges([[60, 138.5]]),
  };
  const liveSnap = captureMediaSnapshot(liveMediaEl);
  assert(liveSnap.isLive === true, 'duration === Infinity marks snapshot.isLive = true');
  assert(liveSnap.duration === null, 'duration === Infinity still normalizes duration to null');
  assert(liveSnap.ended === false, 'live stream snapshot never marks ended = true');

  const normalizedAdapterLive = normalizeMediaSnapshot({ paused: false, currentTime: 50, duration: Infinity });
  assert(normalizedAdapterLive.isLive === true, 'normalizeMediaSnapshot detects duration: Infinity as isLive: true');

  // 7. Live-Edge Catchup (seekToLive) via ACTION_MATRIX
  console.log('\nTest 7: seekToLive via ACTION_MATRIX (native & adapter)');
  const nativeRes = await actions.execute(liveMediaEl, 'seekToLive');
  assert(nativeRes === true && liveMediaEl.currentTime === 138.5, 'Native seekToLive jumps to end of seekable ranges (138.5)');

  const bufferedOnlyEl = {
    currentTime: 10,
    duration: Infinity,
    seekable: createMockTimeRanges([]),
    buffered: createMockTimeRanges([[0, 88.25]]),
  };
  await actions.execute(bufferedOnlyEl, 'seekToLive');
  assert(bufferedOnlyEl.currentTime === 88.25, 'Native seekToLive falls back to buffered end when seekable is empty');

  let adapterSeekedLive = false;
  const liveAdapter = {
    isLive: () => true,
    seekToLive: () => {
      adapterSeekedLive = true;
      return true;
    },
    getState: () => ({ paused: false, currentTime: 40, duration: Infinity, isLive: true }),
  };
  const adapterRes = await actions.execute(liveAdapter, 'seekToLive');
  assert(adapterRes === true && adapterSeekedLive === true, 'Adapter seekToLive() is invoked via ACTION_MATRIX');

  // 8. FluentInstance.isLive() & FluentInstance.seekToLive()
  console.log('\nTest 8: FluentInstance.isLive() & FluentInstance.seekToLive()');
  const fluentClient = createSRemote({ fallbackToDom: false });
  let fluentSeekedToLive = false;
  fluentClient.adapters.register(
    {
      isLive: () => true,
      seekToLive: () => {
        fluentSeekedToLive = true;
        return true;
      },
      getState: () => ({ paused: false, isLive: true, currentTime: 20, duration: Infinity }),
    },
    'live_stream_1',
  );
  const inst = fluentClient.select('live_stream_1');
  assert(inst.isLive() === true, 'FluentInstance.isLive() returns true for live adapter');
  await inst.seekToLive();
  assert(fluentSeekedToLive === true, 'await FluentInstance.seekToLive() executes seekToLive on live adapter');

  console.log('\n====================================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('====================================================\n');
  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
