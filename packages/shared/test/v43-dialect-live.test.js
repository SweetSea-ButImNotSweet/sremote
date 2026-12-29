import { createSRemote } from '../../sdk/dist/index.mjs';
import { createLifecycleHandlers } from '../../userscript/src/parent/handlers/lifecycle.js';
import {
  CANONICAL_EVENTS,
  EVENT_DIALECT_TABLE,
  normalizeDialect,
  resolveCanonicalEvents,
  resolvePrimaryCanonical,
  toDialectEvent,
} from '../src/events/dialect.js';
import { normalizeMediaSnapshot } from '../src/events/snapshot.js';
import { actions, captureMediaSnapshot, createCanonicalEventBus, instance, normalizeIngressEvent } from '../src/index.js';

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
    assert(JSON.stringify(resolvedSRemote) === JSON.stringify(row.canonical), `sremote '${row.sremote}' resolves to [${row.canonical.join(', ')}]`);
    assert(JSON.stringify(resolvedVivid) === JSON.stringify(row.canonical), `vivid '${row.vivid}' resolves to [${row.canonical.join(', ')}]`);
    row.canonical.forEach((canonicalId, idx) => {
      assert(toDialectEvent(canonicalId, 'html5') === (row.html5[idx] || row.html5[0]), `toDialectEvent('${canonicalId}', 'html5') === '${row.html5[idx] || row.html5[0]}'`);
      assert(toDialectEvent(canonicalId, 'sremote') === row.sremote, `toDialectEvent('${canonicalId}', 'sremote') === '${row.sremote}'`);
      assert(toDialectEvent(canonicalId, 'vivid') === row.vivid, `toDialectEvent('${canonicalId}', 'vivid') === '${row.vivid}'`);
    });
  }

  // 2. 'progress' Collision Guard & Canonical ID Separation
  console.log('\nTest 2: Collision guard for "progress" & Canonical IDs');
  assert(JSON.stringify(resolveCanonicalEvents('progress', 'html5')) === JSON.stringify([CANONICAL_EVENTS.BUFFER_PROGRESS]), "html5 'progress' -> ['buffer:progress']");
  assert(JSON.stringify(resolveCanonicalEvents('progress', 'vivid')) === JSON.stringify([CANONICAL_EVENTS.BUFFER_PROGRESS]), "vivid 'progress' -> ['buffer:progress']");
  assert(JSON.stringify(resolveCanonicalEvents('progress', 'sremote')) === JSON.stringify([CANONICAL_EVENTS.TIME_UPDATE]), "sremote 'progress' -> ['timeupdate']");
  assert(
    JSON.stringify(resolveCanonicalEvents('buffer:update', 'html5')) === JSON.stringify([CANONICAL_EVENTS.BUFFER_PROGRESS]),
    "zero-config 'buffer:update' -> ['buffer:progress']",
  );
  assert(JSON.stringify(resolveCanonicalEvents('preload', 'html5')) === JSON.stringify([CANONICAL_EVENTS.BUFFER_PROGRESS]), "zero-config 'preload' -> ['buffer:progress']");
  assert(resolvePrimaryCanonical('buffering', 'html5') === 'waiting', "resolvePrimaryCanonical('buffering') -> 'waiting'");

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
  const defaultInternals = defaultClient[Symbol.for('__sremote_internals__')];
  defaultInternals.dispatchClientEvent('play', { instanceId: 'yt_1', state: { paused: false } });
  defaultInternals.dispatchClientEvent('playing', { instanceId: 'yt_1', state: { paused: false } });
  assert(dropCount === 2, 'Zero-config "drop" listener fired on both play and playing');
  assert(lastDropPayload?.event === 'drop' && lastDropPayload?.canonicalEvent === 'playing', 'Payload carries dialect event and canonicalEvent');

  defaultClient.off('drop', dropHandler);
  defaultInternals.dispatchClientEvent('play', { instanceId: 'yt_1', state: { paused: false } });
  assert(dropCount === 2, 'off("drop", handler) cleanly removes all underlying canonical bindings');

  // 4. Configurable eventDialect ('vivid' and 'sremote') + wildcard
  console.log('\nTest 4: Configured eventDialect & wildcard emission');
  const vividClient = createSRemote({ fallbackToDom: false, eventDialect: 'vivid' });
  const vividInternals = vividClient[Symbol.for('__sremote_internals__')];
  let starEvents = [];
  vividClient.on('*', payload => starEvents.push(payload));
  vividInternals.dispatchClientEvent('timeupdate', { instanceId: 'v1' });
  vividInternals.dispatchClientEvent('waiting', { instanceId: 'v1' });
  assert(starEvents[0]?.event === 'beat' && starEvents[0]?.canonicalEvent === 'timeupdate', 'Vivid wildcard translates timeupdate -> beat');
  assert(starEvents[1]?.event === 'catch-breath' && starEvents[1]?.canonicalEvent === 'waiting', 'Vivid wildcard translates waiting -> catch-breath');

  const sremoteClient = createSRemote({ fallbackToDom: false, eventDialect: 'sremote' });
  const sremoteInternals = sremoteClient[Symbol.for('__sremote_internals__')];
  let semanticProgressCount = 0;
  sremoteClient.on('progress', () => semanticProgressCount++);
  sremoteInternals.dispatchClientEvent('progress', { instanceId: 's1', sourceDialect: 'html5' }); // HTML5 network buffer progress -> buffer:progress
  assert(semanticProgressCount === 0, "sremote dialect ignores HTML5 network 'progress' on 'progress' listener");
  sremoteInternals.dispatchClientEvent('timeupdate', { instanceId: 's1' });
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
  const nativeRes = await actions.run(liveMediaEl, 'seekToLive');
  assert(nativeRes.ok === true && liveMediaEl.currentTime === 138.5, 'Native seekToLive jumps to end of seekable ranges (138.5)');

  const bufferedOnlyEl = { currentTime: 10, duration: Infinity, seekable: createMockTimeRanges([]), buffered: createMockTimeRanges([[0, 88.25]]) };
  await actions.run(bufferedOnlyEl, 'seekToLive');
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
  const adapterRes = await actions.run(liveAdapter, 'seekToLive');
  assert(adapterRes.ok === true && adapterSeekedLive === true, 'Adapter seekToLive() is invoked via ACTION_MATRIX');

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

  // 9. Engine Refactor: wrapAdapter Ingress Normalization (YouTube 'buffering' -> 'waiting' + 'state')
  console.log('\nTest 9: wrapAdapter ingress normalization & STATE_CHANGING_EVENTS');
  const emittedFromAdapter = [];
  const ytMockAdapter = actions.wrapAdapter(
    { getState: () => ({ paused: false, isBuffering: true, currentTime: 10, duration: 100 }) },
    { instanceId: 'yt_buf_1', onEmit: (ev, payload) => emittedFromAdapter.push({ ev, payload }) },
  );
  ytMockAdapter.emit('buffering', { state: { paused: false } });
  assert(
    emittedFromAdapter.some(e => e.ev === 'waiting'),
    "wrapAdapter normalizes 'buffering' -> 'waiting'",
  );
  assert(
    emittedFromAdapter.some(e => e.ev === 'state'),
    "Normalized 'waiting' triggers STATE_CHANGING_EVENTS ('state')",
  );

  // 10. Runtime Dialect Switching (Snapshot Policy), AbortSignal, Re-entrancy & Provenance Dedup
  console.log('\nTest 10: CanonicalEventBus Snapshot Policy, AbortSignal, Re-entrancy & Provenance Dedup');
  const bus = createCanonicalEventBus({ defaultDialect: 'html5' });
  let html5ProgressHits = 0;
  let sremoteProgressHits = 0;
  bus.on('progress', () => html5ProgressHits++); // Snapshot: html5 -> buffer:progress
  bus.setDialect('sremote');
  bus.on('progress', () => sremoteProgressHits++); // Snapshot: sremote -> timeupdate

  const netEv = normalizeIngressEvent('progress', {}, { sourceDialect: 'html5' });
  bus.emit(netEv.canonicalEvent, netEv.payload);
  assert(html5ProgressHits === 1 && sremoteProgressHits === 0, 'Snapshot policy preserves old html5 listener after setDialect("sremote")');

  const timeEv = normalizeIngressEvent('progress', {}, { sourceDialect: 'sremote' });
  bus.emit(timeEv.canonicalEvent, timeEv.payload);
  assert(html5ProgressHits === 1 && sremoteProgressHits === 1, 'New sremote listener receives timeupdate without colliding with html5 listener');

  // AbortSignal cleanup
  const ac = new AbortController();
  let abortedHits = 0;
  bus.on('waiting', () => abortedHits++, { signal: ac.signal });
  bus.emit('waiting', { eventId: 9001 });
  ac.abort();
  bus.emit('waiting', { eventId: 9002 });
  assert(abortedHits === 1, 'AbortSignal cleanly unsubscribes listener and allows consecutive distinct waiting events');

  // Provenance dedup (same eventId forwarded twice -> fires once)
  let dedupHits = 0;
  bus.on('waiting', () => dedupHits++);
  bus.emit('waiting', { eventId: 9003 });
  bus.emit('waiting', { eventId: 9003 });
  assert(dedupHits === 1, 'Provenance dedup blocks duplicate forward of same eventId');

  // Re-entrant off() inside handler
  let reentrantOtherHits = 0;
  const selfOff = () => bus.off('pause', selfOff);
  bus.on('pause', selfOff);
  bus.on('pause', () => reentrantOtherHits++);
  bus.emit('pause', { eventId: 9004 });
  assert(reentrantOtherHits === 1, 'Re-entrant off() during dispatch does not break sibling listener iteration');
  bus.destroy();

  // 11. Userscript Lifecycle Delegation
  console.log('\nTest 11: Userscript lifecycle handler delegates dialect events through InstanceManager');
  const usMgr = instance.createManager();
  const lifecycle = createLifecycleHandlers({
    instanceManager: usMgr,
    validateDomainAccess: () => true,
    dispatchCommand: async () => {},
    logger: { scope: () => ({ log: () => {}, error: () => {} }) },
  });
  let usDropHits = 0;
  const unbindUs = lifecycle.onEvent('drop', () => usDropHits++);
  usMgr.emitGlobalEvent('play', { instanceId: 'us_1' });
  assert(usDropHits === 1, 'Userscript lifecycle.onEvent("drop") receives "play" via InstanceManager bus');
  unbindUs();
  usMgr.emitGlobalEvent('play', { instanceId: 'us_1' });
  assert(usDropHits === 1, 'Userscript lifecycle unbind removes dialect listener cleanly');

  console.log('\n====================================================');
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log('====================================================\n');
  if (failed > 0) process.exit(1);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
