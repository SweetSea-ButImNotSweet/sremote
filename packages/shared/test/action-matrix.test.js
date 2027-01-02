import { evaluateCapabilities, wrapAdapter } from '../src/internal.js';
import { actions } from '../src/public.js';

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

async function runTestSuite() {
  console.log('=== [Action Fallback Matrix & Intervention Control Test Suite] ===\n');

  // ----------------------------------------------------
  // TEST 1: Raw Mode (strict: true) - Zero Polyfill & Unsupported Feedback
  // ----------------------------------------------------
  console.log('Test 1: Adapter with mode="raw" disables synthetic polyfills');
  let rawPlayCalled = false;
  let rawPauseCalled = false;

  const rawAdapter = wrapAdapter({
    mode: 'raw',
    play() {
      rawPlayCalled = true;
    },
    pause() {
      rawPauseCalled = true;
    },
    paused: true,
  });

  // Direct play/pause works
  const playRes = await actions.run(rawAdapter, { action: 'play' });
  assert(playRes.ok === true && rawPlayCalled, 'Direct play() executed successfully in raw mode');

  const pauseRes = await actions.run(rawAdapter, { action: 'pause' });
  assert(pauseRes.ok === true && rawPauseCalled, 'Direct pause() executed successfully in raw mode');

  // Synthetic toggle must be rejected (ok: false, UNSUPPORTED_ACTION)
  const toggleRes = await actions.run(rawAdapter, { action: 'toggle' });
  assert(toggleRes.ok === false && toggleRes.error?.code === 'UNSUPPORTED_ACTION', 'Synthetic toggle() returns UNSUPPORTED_ACTION when mode="raw"');

  // Synthetic stop must be rejected (ok: false, UNSUPPORTED_ACTION)
  const stopRes = await actions.run(rawAdapter, { action: 'stop' });
  assert(stopRes.ok === false && stopRes.error?.code === 'UNSUPPORTED_ACTION', 'Synthetic stop() returns UNSUPPORTED_ACTION when mode="raw"');

  // actions.can reports false for unhandled actions in raw mode
  assert(actions.can(rawAdapter, 'play') === true, 'actions.can reports play=true');
  assert(actions.can(rawAdapter, 'stop') === false, 'actions.can reports stop=false in raw mode');
  assert(actions.can(rawAdapter, 'toggle') === false, 'actions.can reports toggle=false in raw mode');

  // evaluateCapabilities must report false for toggle and stop
  const rawCaps = evaluateCapabilities(rawAdapter);
  assert(rawCaps.play === true, 'rawCaps.play is true');
  assert(rawCaps.toggle === false, 'rawCaps.toggle is false in raw mode');
  assert(rawCaps.stop === false, 'rawCaps.stop is false in raw mode');

  // ----------------------------------------------------
  // TEST 2: Managed Mode (Default) - Automatic Polyfills
  // ----------------------------------------------------
  console.log('\nTest 2: Adapter with default mode="managed" executes polyfills');
  let managedPlayCalled = false;
  let managedPauseCalled = false;
  let managedPausedState = true;

  const managedAdapter = wrapAdapter({
    play() {
      managedPlayCalled = true;
      managedPausedState = false;
    },
    pause() {
      managedPauseCalled = true;
      managedPausedState = true;
    },
    paused() {
      return managedPausedState;
    },
  });

  // Polyfilled toggle plays when paused
  const managedToggleRes1 = await actions.run(managedAdapter, { action: 'toggle' });
  assert(managedToggleRes1.ok === true && managedPlayCalled, 'Polyfilled toggle() plays when paused');

  // Polyfilled toggle pauses when playing
  const managedToggleRes2 = await actions.run(managedAdapter, { action: 'toggle' });
  assert(managedToggleRes2.ok === true && managedPauseCalled, 'Polyfilled toggle() pauses when playing');

  // Polyfilled stop pauses
  managedPauseCalled = false;
  const managedStopRes = await actions.run(managedAdapter, { action: 'stop' });
  assert(managedStopRes.ok === true && managedPauseCalled, 'Polyfilled stop() pauses the player');

  // evaluateCapabilities reports true for toggle and stop in managed mode
  const managedCaps = evaluateCapabilities(managedAdapter);
  assert(managedCaps.toggle === true, 'managedCaps.toggle is true via polyfill');
  assert(managedCaps.stop === true, 'managedCaps.stop is true via polyfill');

  // ----------------------------------------------------
  // TEST 3: Granular Interventions (polyfill=true, autoEmit=false)
  // ----------------------------------------------------
  console.log('\nTest 3: Granular interventions (polyfill=true, autoEmit=false)');
  let emittedEvents = [];
  const noEmitAdapter = wrapAdapter({
    interventions: { polyfill: true, autoEmit: false },
    play() {},
    pause() {},
    emit(ev) {
      emittedEvents.push(ev);
    },
  });

  await actions.run(noEmitAdapter, { action: 'play' });
  assert(emittedEvents.length === 0, 'No event was auto-emitted when autoEmit=false');

  // Contrast with default adapter having autoEmit=true
  let autoEmittedEvents = [];
  const autoEmitAdapter = wrapAdapter({
    play() {},
    emit(ev) {
      autoEmittedEvents.push(ev);
    },
  });
  await actions.run(autoEmitAdapter, { action: 'play' });
  assert(autoEmittedEvents.includes('play'), 'Event "play" was auto-emitted when autoEmit=true');

  // ----------------------------------------------------
  // TEST 4: Attached DOM Fallback isolation
  // ----------------------------------------------------
  console.log('\nTest 4: Attached DOM Fallback isolation');
  const mockMedia = { tagName: 'VIDEO', loop: false, paused: true };

  const domFallbackAllowed = wrapAdapter({ interventions: { domFallback: true }, mediaElement: mockMedia, play() {} });

  const repeatRes = await actions.run(domFallbackAllowed, { action: 'repeat', value: true });
  assert(repeatRes.ok === true && mockMedia.loop === true, 'DOM fallback executes repeat on attached mediaElement');

  mockMedia.loop = false;
  const domFallbackBlocked = wrapAdapter({ interventions: { domFallback: false }, mediaElement: mockMedia, play() {} });

  const repeatBlockedRes = await actions.run(domFallbackBlocked, { action: 'repeat', value: true });
  assert(repeatBlockedRes.ok === false && mockMedia.loop === false, 'DOM fallback blocked when interventions.domFallback=false');

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log(`\n====================================================`);
  console.log(`Results: ${passed} passed, ${failed} failed`);
  console.log(`====================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch(err => {
  console.error('Test Suite encountered an unexpected error:', err);
  process.exit(1);
});
