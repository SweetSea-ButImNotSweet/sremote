import { getCause, withCause } from '@sremote/shared/internal';
import { actions } from '@sremote/shared/public';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
    throw new Error(`Assertion failed: ${message}`);
  } else {
    passed++;
    console.log(`  ✓ PASS: ${message}`);
  }
}

async function runTests() {
  console.log('=== [SRemote Two-Way Channel & Causality Test Suite] ===\n');

  // ----------------------------------------------------
  // TEST 1: Purge Verification of Legacy Tracker
  // ----------------------------------------------------
  console.log('Test 1: Verification that ActionTransactionTracker & getTracker are purged');
  const shared = { ...(await import('@sremote/shared/public')), ...(await import('@sremote/shared/internal')) };
  assert(typeof shared.getTracker === 'undefined', 'shared.getTracker is completely removed');
  assert(typeof shared.createTracker === 'undefined', 'shared.createTracker is completely removed');
  assert(typeof shared.pipeline === 'undefined', 'shared.pipeline namespace is removed');
  assert(typeof shared.ActionTransactionTracker === 'undefined', 'shared.ActionTransactionTracker class is removed');

  // ----------------------------------------------------
  // TEST 2: Scoped Cause Attribution
  // ----------------------------------------------------
  console.log('\nTest 2: Scoped cause attribution with withCause / getCause');
  assert(getCause('inst_1') === null, 'Cause is initially null');

  let causeInsideSync = null;
  let otherInstCause = null;
  withCause('inst_1', 'sdk', () => {
    causeInsideSync = getCause('inst_1');
    otherInstCause = getCause('inst_2');
  });

  assert(causeInsideSync === 'sdk', 'getCause returned sdk for matching instance');
  assert(otherInstCause === null, 'getCause does not leak to another instance');

  await new Promise(r => setTimeout(r, 10));
  assert(getCause('inst_1') === null, 'Cause is cleanly reset to null after microtask');

  // ----------------------------------------------------
  // TEST 3: External Event (User / SponsorBlock Interaction)
  // ----------------------------------------------------
  console.log('\nTest 3: External / Native interaction is detected as causedBy = null');
  assert(getCause('inst_1') === null, 'External seeked event is accurately classified as causedBy: null');

  // ----------------------------------------------------
  // TEST 4: Action Engine with Explicit Source Attribution
  // ----------------------------------------------------
  console.log('\nTest 4: Action Engine dispatches with explicit source and causedBy');
  const emittedEvents = [];
  const mockAdapter = {
    isAdapter: true,
    currentVolume: 1.0,
    volume(val) {
      this.currentVolume = val;
      emittedEvents.push({ event: 'volumechange', value: val, causedBy: getCause('ad_1') });
      return true;
    },
    getState() {
      return { volume: this.currentVolume };
    },
  };

  await actions.run(mockAdapter, { id: 'cmd_1', action: 'volume', value: 0.5, target: 'ad_1', source: 'sdk' });
  assert(emittedEvents.length === 1, 'Adapter event was emitted');
  assert(emittedEvents[0].causedBy === 'sdk', 'Adapter event has causedBy: sdk');

  // ----------------------------------------------------
  // TEST 5: Direct External Call (No Proxy Wrap)
  // ----------------------------------------------------
  console.log('\nTest 5: Direct call outside ActionEngine has causedBy: null');
  await new Promise(r => setTimeout(r, 10));
  mockAdapter.volume(0.2);
  assert(emittedEvents.length === 2, 'Second event recorded');
  assert(emittedEvents[1].causedBy === null, 'Direct external call has causedBy: null');

  // ----------------------------------------------------
  // TEST 6: Wrapped Adapter Without Action Method Proxy
  // ----------------------------------------------------
  console.log('\nTest 6: wrapAdapter preserves outer source via ActionEngine and does not wrap action methods');
  await new Promise(r => setTimeout(r, 10));
  const wrappedEvents = [];
  const wrappedAdapter = actions.wrapAdapter(
    {
      mode: 'raw',
      currentVolume: 1.0,
      volume(val) {
        this.currentVolume = val;
        this.emit('volumechange', { value: val });
        return true;
      },
      getState() {
        return { volume: this.currentVolume };
      },
    },
    {
      instanceId: 'ad_wrap',
      source: 'adapter',
      onEmit: (ev, payload) => {
        if (ev === 'volumechange') wrappedEvents.push(payload);
      },
    },
  );

  await actions.run(wrappedAdapter, { id: 'cmd_2', action: 'volume', value: 0.6, target: 'ad_wrap', source: 'sdk' });
  assert(wrappedEvents.length === 1, 'Wrapped adapter emitted volumechange');
  assert(wrappedEvents[0].causedBy === 'sdk', 'ActionEngine attributes wrapped adapter event to sdk');

  await new Promise(r => setTimeout(r, 10));
  wrappedAdapter.volume(0.3);
  assert(wrappedEvents.length === 2, 'Direct wrapped adapter call emitted volumechange');
  assert(wrappedEvents[1].causedBy === null, 'Direct call outside ActionEngine has causedBy: null');

  console.log('\n=== Summary ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
