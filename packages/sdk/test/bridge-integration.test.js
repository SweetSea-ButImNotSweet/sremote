import { createSRemote, SRemoteClient } from '../dist/index.mjs';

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
  console.log('=== [SRemote SDK & Host Bridge Integration Test Suite] ===\n');

  // Setup DOM mock in Node environment
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = globalThis;
  }
  globalThis.window.addEventListener = globalThis.window.addEventListener || (() => {});
  globalThis.window.removeEventListener = globalThis.window.removeEventListener || (() => {});
  globalThis.window.dispatchEvent = globalThis.window.dispatchEvent || (() => true);
  if (typeof globalThis.document === 'undefined') {
    const mockElements = new Map();
    globalThis.document = {
      querySelector(sel) {
        return mockElements.get(sel) || null;
      },
      querySelectorAll() {
        return [];
      },
      documentElement: {},
      hidden: false,
    };
    globalThis._mockElements = mockElements;
  }

  // ----------------------------------------------------
  // TEST 1: Auto-Hello on Ready (Resolving On-Demand Handshake)
  // ----------------------------------------------------
  console.log('Test 1: Auto-Hello Triggered on ready()');
  let helloCalled = false;
  let helloOptions = null;

  let lockPasskeyReceived = null;

  const mockBridge = {
    [Symbol.for('__sremote_native_driver__')]: true,
    request(scope, action, payload, ctx) {
      if (scope === 'lifecycle' && action === 'hello') {
        helloCalled = true;
        helloOptions = payload;
        return true;
      }
      if (scope === 'lifecycle' && action === 'lock') {
        lockPasskeyReceived = ctx?.passkey ?? null;
        return true;
      }
      if (scope === 'instances' && action === 'list') return ['inst_1'];
      if (scope === 'instances' && action === 'status') return { paused: false, currentTime: 10 };
      if (scope === 'instances' && action === 'capabilities') return { canPlay: true, canPause: true };
      return null;
    },
    execute(action, payload, ctx) {
      const id = ctx?.targetId ?? null;
      if (action === 'play' && id === 'not_found') {
        return Promise.resolve({ ok: false, data: null, error: { code: 'INSTANCE_NOT_FOUND', message: 'Instance not found' } });
      }
      if (action === 'bindMetadata') {
        metaBound = { meta: payload, id, key: ctx?.passkey ?? null };
        return Promise.resolve({ ok: true, data: true, error: null });
      }
      if (action === 'setIframeCSS') {
        cssSet = { css: payload?.css, id, key: ctx?.passkey ?? null };
        return Promise.resolve({ ok: true, data: true, error: null });
      }
      if (action === 'customPing') {
        rpcCalled = { action, params: payload, id, key: ctx?.passkey ?? null };
        return Promise.resolve({ ok: true, data: { custom: 42 }, error: null });
      }
      return Promise.resolve({ ok: true, data: true, error: null, instanceId: id, action });
    },
    on(_event, _handler) {
      return () => {};
    },
    off() {},
  };

  globalThis[Symbol.for('__sremote_native_driver__')] = mockBridge;

  const client = new SRemoteClient({ debug: false });
  await client.ready();

  assert(helloCalled === true, 'sremote.ready() automatically calls hello() on host bridge');
  assert(helloOptions?.trackParent === true, 'hello() called with trackParent: true');

  // ----------------------------------------------------
  // TEST 2: Fluent Chaining Fail-Fast & Lenient Mode
  // ----------------------------------------------------
  console.log('\nTest 2: Fluent Chaining Fail-Fast vs Lenient');

  let metaBound = null;
  let errorThrown = false;
  try {
    // Calling select with 'not_found' should fail-fast by default
    await client.select('not_found').play();
  } catch (err) {
    console.log('Caught error:', err);
    errorThrown = true;
    assert(err.code === 'INSTANCE_NOT_FOUND', `Strict chain caught expected error code: ${err.code}`);
  }
  assert(errorThrown === true, 'Strict mode throws Error on response.ok === false');

  // Lenient mode should swallow the error without throwing
  let lenientSuccess = false;
  try {
    await client.select('not_found').lenient().play();
    lenientSuccess = true;
  } catch {
    lenientSuccess = false;
  }
  assert(lenientSuccess === true, 'Lenient mode recovers gracefully when command fails');

  // Lenient option on select() and createSRemote()
  let selectLenientSuccess = false;
  try {
    await client.select('not_found', { lenient: true }).play();
    selectLenientSuccess = true;
  } catch {
    selectLenientSuccess = false;
  }
  assert(selectLenientSuccess === true, 'select(target, { lenient: true }) recovers gracefully when command fails');

  const lenientClient = createSRemote({ fallbackToDom: false, lenient: true });
  let clientLenientSuccess = false;
  try {
    await lenientClient.select('not_found').play();
    clientLenientSuccess = true;
  } catch {
    clientLenientSuccess = false;
  }
  assert(clientLenientSuccess === true, 'createSRemote({ lenient: true }) inherits lenient mode in select()');

  // ----------------------------------------------------
  // TEST 3: Selector & Polymorphic ID Routing
  // ----------------------------------------------------
  console.log('\nTest 3: Selector & Element Polymorphism');

  const mockIframe = {
    nodeType: 1,
    id: 'my-video-frame',
    getAttribute(attr) {
      if (attr === 'data-sremote-id') return 'custom-assigned-id';
      return null;
    },
  };
  globalThis._mockElements.set('#my-video-frame', mockIframe);

  const instanceFromSelector = client.select('#my-video-frame');
  const resolvedTarget = instanceFromSelector.resolveTarget();
  assert(resolvedTarget === 'custom-assigned-id', `Selector resolved element custom ID: ${resolvedTarget}`);

  const directElementInstance = client.select(mockIframe);
  const resolvedDirect = directElementInstance.resolveTarget();
  assert(resolvedDirect === 'custom-assigned-id', `Direct HTMLIFrameElement resolved target: ${resolvedDirect}`);

  // ----------------------------------------------------
  // TEST 4: Session Lock & Passkey Contract
  // ----------------------------------------------------
  console.log('\nTest 4: Session Lock Passkey Propagation');
  lockPasskeyReceived = null;

  client.options.passkey = 'secret_key_123';
  client.lock();
  assert(lockPasskeyReceived === 'secret_key_123', `lock() forwarded passkey correctly: ${lockPasskeyReceived}`);
  client.options.passkey = null;

  // ----------------------------------------------------
  // TEST 5: Auto-Queue Command Execution Prior to Ready
  // ----------------------------------------------------
  console.log('\nTest 5: Auto-Queue Command Buffer Execution');
  const delayedClient = new SRemoteClient({ debug: false, timeout: 3000 });
  // Call command before ready via fluent select()
  const delayedInternals = delayedClient[Symbol.for('__sremote_internals__')];
  const queuedPlayPromise = delayedClient.select().play();
  await Promise.resolve();
  assert(delayedInternals.commandQueue.length === 1, 'Command successfully enqueued in Auto-Queue buffer');

  // Trigger ready, which should flush command buffer
  await delayedClient.ready();
  await queuedPlayPromise;
  assert(delayedInternals.commandQueue.length === 0, 'Queued command executed seamlessly upon connection readiness');

  // ----------------------------------------------------
  // TEST 6: 100% Fluent Surface & Internal Encapsulation
  // ----------------------------------------------------
  console.log('\nTest 6: 100% Fluent Surface & Internal Encapsulation');
  assert(client.play === undefined, 'Root SRemoteClient.play is removed');
  assert(client.status === undefined, 'Root SRemoteClient.status is removed');
  assert(client.css === undefined, 'Root SRemoteClient.css is removed');
  assert(client.rpc.call === undefined, 'Root SRemoteClient.rpc.call is removed');
  assert(client.instance === undefined, 'Duplicate SRemoteClient.instance alias is removed');
  assert(client.bridgeDriver === undefined, 'Internal bridgeDriver is encapsulated');
  assert(client.fsm === undefined, 'Internal fsm is encapsulated');
  assert(client.execute === undefined, 'Internal execute() is encapsulated');

  let rpcCalled = null;
  let cssSet = null;
  mockBridge.rpc = {
    call(action, params, id, key) {
      if (action === 'setIframeCSS') {
        cssSet = { css: params?.css, id, key };
        return Promise.resolve({ ok: true, data: true, error: null });
      }
      rpcCalled = { action, params, id, key };
      return Promise.resolve({ ok: true, data: { custom: 42 }, error: null });
    },
  };

  const inst = client.select('inst_1').key('fluent_key');
  const offChain = inst.off('play');
  assert(offChain === inst, 'FluentInstance.off() returns this for chaining');

  await inst.css('body { color: red; }').bindMetadata({ title: 'Track 1' }).play();
  assert(cssSet?.css === 'body { color: red; }' && cssSet?.id === 'inst_1' && cssSet?.key === 'fluent_key', 'FluentInstance.css() chains and forwards target + key');
  assert(metaBound?.meta?.title === 'Track 1' && metaBound?.id === 'inst_1' && metaBound?.key === 'fluent_key', 'FluentInstance.bindMetadata() chains and forwards target + key');

  const rpcRes = await inst.rpc('customPing', { n: 1 });
  assert(
    rpcRes?.data?.custom === 42 && rpcCalled?.action === 'customPing' && rpcCalled?.id === 'inst_1' && rpcCalled?.key === 'fluent_key',
    'FluentInstance.rpc() resolves RPC result with target + key',
  );

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n=== Summary ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
