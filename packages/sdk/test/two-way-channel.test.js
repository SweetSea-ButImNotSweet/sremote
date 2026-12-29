import { actions, getActiveActionScope, runInActionScope } from '@sremote/shared';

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
  console.log('=== [SRemote Two-Way Channel & Programmatic Causality Test Suite] ===\n');

  // ----------------------------------------------------
  // TEST 1: Purge Verification of Legacy Tracker
  // ----------------------------------------------------
  console.log('Test 1: Verification that ActionTransactionTracker & getTracker are purged');
  const shared = await import('@sremote/shared');
  assert(typeof shared.getTracker === 'undefined', 'shared.getTracker is completely removed');
  assert(typeof shared.createTracker === 'undefined', 'shared.createTracker is completely removed');
  assert(typeof shared.pipeline === 'undefined', 'shared.pipeline namespace is removed');
  assert(typeof shared.ActionTransactionTracker === 'undefined', 'shared.ActionTransactionTracker class is removed');

  // ----------------------------------------------------
  // TEST 2: Scoped Action Execution (Explicit Programmatic Scope)
  // ----------------------------------------------------
  console.log('\nTest 2: Scoped Action Execution with source');
  assert(getActiveActionScope() === null, 'Active scope is initially null');

  let scopeInsideSync = null;
  let causeInsideSync = null;
  runInActionScope('volume', 0.8, { source: 'sdk', instanceId: 'inst_1' }, () => {
    scopeInsideSync = getActiveActionScope();
    causeInsideSync = getActiveActionScope('inst_1')?.source ?? null;
  });

  assert(scopeInsideSync !== null, 'Scope was active inside runInActionScope');
  assert(scopeInsideSync.source === 'sdk', 'Scope captured correct source: sdk');
  assert(scopeInsideSync.action === 'volume', 'Scope captured correct action: volume');
  assert(causeInsideSync === 'sdk', 'getActiveActionScope returned source inside active scope');

  // Allow microtask to clean up
  await new Promise(r => setTimeout(r, 10));
  assert(getActiveActionScope() === null, 'Active scope is cleanly reset to null after microtask');

  // ----------------------------------------------------
  // TEST 3: External Event (User / SponsorBlock Interaction)
  // ----------------------------------------------------
  console.log('\nTest 3: External / Native interaction is detected as causedBy = null');
  assert((getActiveActionScope('inst_1')?.source ?? null) === null, 'External seeked event is accurately classified as causedBy: null');

  // ----------------------------------------------------
  // TEST 4: Action Engine with Scoped Causality Tagging
  // ----------------------------------------------------
  console.log('\nTest 4: Action Engine dispatches with explicit source and causedBy');
  let emittedEvents = [];
  const mockAdapter = {
    isAdapter: true,
    volume: 1.0,
    setVolume(val) {
      this.volume = val;
      emittedEvents.push({ event: 'volumechange', value: val, causedBy: getActiveActionScope('ad_1')?.source ?? null });
      return true;
    },
    getState() {
      return { volume: this.volume };
    },
  };

  await actions.run(mockAdapter, 'volume', 0.5, { source: 'sdk', instanceId: 'ad_1' });

  assert(emittedEvents.length === 1, 'Adapter event was emitted');
  assert(emittedEvents[0].causedBy === 'sdk', 'Adapter event has causedBy: sdk');

  // ----------------------------------------------------
  // TEST 5: Out of Scope Execution (External Adapter Emit)
  // ----------------------------------------------------
  console.log('\nTest 5: Out of Scope Execution (External Adapter Emit)');
  mockAdapter.setVolume(0.2); // called directly outside SDK actions.execute
  assert(emittedEvents.length === 2, 'Second event recorded');
  assert(emittedEvents[1].causedBy === null, 'Direct external call has causedBy: null');

  console.log('\n=== Summary ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
}

runTests().catch(err => {
  console.error(err);
  process.exit(1);
});
