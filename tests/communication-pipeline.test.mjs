import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { BridgeDriver } from '../packages/sdk/src/drivers/bridge.js';
import { AdapterDriver } from '../packages/sdk/src/drivers/adapter.js';
import { MediaSessionDriver } from '../packages/sdk/src/drivers/mediasession.js';
import { ERROR_CODE, ok } from '../packages/shared/src/index.js';
import { classifyTarget, ConnectionManager, createConnectionStateMachine, TransportState } from '../packages/shared/src/internal.js';

globalThis.HTMLMediaElement ??= class {
  play() {}
  pause() {}
};
globalThis.window ??= globalThis;
globalThis.window.addEventListener ??= () => {};
globalThis.window.removeEventListener ??= () => {};
globalThis.window.dispatchEvent ??= () => true;
globalThis.MutationObserver ??= class {
  observe() {}
  disconnect() {}
};
globalThis.document ??= {
  addEventListener() {},
  removeEventListener() {},
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '$') {
      return { shortCircuit: true, url: 'sremote:monkey-stub' };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'sremote:monkey-stub') {
      return {
        shortCircuit: true,
        format: 'module',
        source:
          'export const unsafeWindow = globalThis; export const GM_deleteValue = () => {}; export const GM_getValue = () => undefined; export const GM_listValues = () => []; export const GM_registerMenuCommand = () => {}; export const GM_setValue = () => {};',
      };
    }
    if (url.includes('.css')) {
      return { shortCircuit: true, format: 'module', source: 'export default "";' };
    }
    return nextLoad(url, context);
  },
});

const { enqueuePendingCommand, failPendingCommandsForInstance, failQueuedCommands, flushPendingCommands, pendingCmds, pendingCommandQueue, trackCmd } = await import(
  '../packages/userscript/src/parent/queue.js'
);
const { executeSingleTarget } = await import('../packages/userscript/src/parent/dispatch.js');
const { createParentTransport } = await import('../packages/userscript/src/parent/transport.js');

test('enqueuePendingCommand resolves with TIMEOUT when no flush occurs', async () => {
  pendingCommandQueue.length = 0;
  const result = await enqueuePendingCommand({ action: 'play', value: undefined, targetInstanceId: 'inst_missing', cmdId: 'cmd_timeout_1' }, 25);

  assert.equal(result.ok, false);
  assert.equal(result.error.code, ERROR_CODE.TIMEOUT);
  assert.equal(result.instanceId, 'inst_missing');
  assert.equal(pendingCommandQueue.length, 0);
});

test('flushPendingCommands clears queued timer and preserves cmdId', async () => {
  pendingCommandQueue.length = 0;
  pendingCmds.clear();

  const posted = [];
  const mockPort = {
    postMessage(env) {
      posted.push(env);
    },
  };

  const pendingPromise = enqueuePendingCommand({ action: 'volume', value: 0.5, targetInstanceId: 'inst_1', cmdId: 'cmd_custom_42' }, 5000);
  flushPendingCommands('inst_1', mockPort);

  assert.equal(posted.length, 1);
  assert.equal(posted[0].type, 'COMMAND');
  assert.equal(posted[0].data.id, 'cmd_custom_42');
  assert.equal(posted[0].data.action, 'volume');
  assert.equal(posted[0].data.value, 0.5);

  const tracked = pendingCmds.get('cmd_custom_42');
  assert.ok(tracked, 'pendingCmds should track flushed command by cmdId');
  clearTimeout(tracked.timer);
  pendingCmds.delete('cmd_custom_42');
  tracked.resolve(ok(true, { instanceId: 'inst_1', action: 'volume' }));

  const res = await pendingPromise;
  assert.equal(res.ok, true);
});

test('trackCmd fails with DISCONNECTED when port.postMessage throws', async () => {
  pendingCmds.clear();
  const brokenPort = {
    postMessage() {
      throw new Error('Port is closed');
    },
  };

  const res = await trackCmd('play', undefined, 'inst_dead', brokenPort, 'cmd_dead_1', 1000);
  assert.equal(res.ok, false);
  assert.equal(res.error.code, ERROR_CODE.DISCONNECTED);
  assert.equal(pendingCmds.size, 0);
});

test('BridgeDriver.execute forwards cmdId to host bridge and does not expose emit()', async () => {
  let receivedCtx = null;
  const symbolKey = Symbol.for('__sremote_native_driver__');
  const prev = globalThis[symbolKey];

  globalThis[symbolKey] = {
    isSremoteNative: true,
    [symbolKey]: true,
    on() {
      return () => {};
    },
    execute(action, payload, ctx) {
      receivedCtx = { action, payload, ctx };
      return ok(true, { action });
    },
    request(scope, action, payload, ctx) {
      return { scope, action, payload, ctx };
    },
  };

  try {
    const driver = new BridgeDriver({ passkey: 'secret' });
    assert.equal(typeof driver.emit, 'undefined');
    assert.equal(typeof driver.call, 'undefined');

    const res = await driver.execute('play', undefined, { targetId: 'inst_1', cmdId: 'cmd_bridge_99' });
    assert.equal(res.ok, true);
    assert.deepEqual(receivedCtx, {
      action: 'play',
      payload: undefined,
      ctx: { targetId: 'inst_1', passkey: 'secret', cmdId: 'cmd_bridge_99' },
    });

    const reqRes = driver.request('instances', 'tag', 'hero', { targetId: 'inst_1' });
    assert.deepEqual(reqRes, {
      scope: 'instances',
      action: 'tag',
      payload: 'hero',
      ctx: { targetId: 'inst_1', passkey: 'secret', cmdId: null },
    });
  } finally {
    if (prev === undefined) {
      delete globalThis[symbolKey];
    } else {
      globalThis[symbolKey] = prev;
    }
  }
});

test('flushPendingCommands resolves superseded non-playback commands instead of leaking promises', async () => {
  const p1 = enqueuePendingCommand({ action: 'volume', value: 0.2, targetInstanceId: 'inst_q' }, 5000);
  const p2 = enqueuePendingCommand({ action: 'volume', value: 0.8, targetInstanceId: 'inst_q' }, 5000);

  const posted = [];
  const mockPort = {
    postMessage(msg) {
      posted.push(msg);
    },
  };

  flushPendingCommands('inst_q', mockPort);
  const r1 = await p1;
  assert.equal(r1.ok, true);
  assert.equal(r1.data, true);
  assert.equal(posted.length, 1);
  assert.equal(posted[0].type, 'COMMAND');
  assert.equal(posted[0].data.value, 0.8);
  assert.ok(p2 instanceof Promise);
  for (const req of pendingCmds.values()) clearTimeout(req.timer);
  pendingCmds.clear();
});

test('failPendingCommandsForInstance resolves only matching in-flight commands with DISCONNECTED', async () => {
  pendingCmds.clear();
  const mockPort = { postMessage() {} };
  const targetPromise = trackCmd('play', undefined, 'inst_drop', mockPort, 'cmd_drop_1', 5000);
  const otherPromise = trackCmd('pause', undefined, 'inst_keep', mockPort, 'cmd_keep_1', 5000);

  failPendingCommandsForInstance('inst_drop', ERROR_CODE.DISCONNECTED, 'Instance dropped');

  const droppedResult = await targetPromise;
  assert.equal(droppedResult.ok, false);
  assert.equal(droppedResult.error.code, ERROR_CODE.DISCONNECTED);
  assert.equal(droppedResult.instanceId, 'inst_drop');
  assert.equal(pendingCmds.has('cmd_drop_1'), false);
  assert.equal(pendingCmds.has('cmd_keep_1'), true);

  const otherEntry = pendingCmds.get('cmd_keep_1');
  clearTimeout(otherEntry.timer);
  pendingCmds.delete('cmd_keep_1');
  otherEntry.resolve(ok(true, { instanceId: 'inst_keep', action: 'pause' }));
  assert.equal((await otherPromise).ok, true);
});

test('failQueuedCommands resolves pending queue immediately with AUTH_FAILED', async () => {
  pendingCommandQueue.length = 0;
  const queuedPromise = enqueuePendingCommand({ action: 'play', value: undefined, targetInstanceId: 'inst_denied', cmdId: 'cmd_denied_1' }, 5000);

  failQueuedCommands(ERROR_CODE.AUTH_FAILED, 'Permission denied by user');

  const result = await queuedPromise;
  assert.equal(result.ok, false);
  assert.equal(result.error.code, ERROR_CODE.AUTH_FAILED);
  assert.equal(pendingCommandQueue.length, 0);
});

test('executeSingleTarget queues command when port exists but authenticated is false', async () => {
  pendingCommandQueue.length = 0;
  pendingCmds.clear();

  let postedCount = 0;
  let wakeupCount = 0;
  const unauthTarget = {
    port: {
      postMessage() {
        postedCount++;
      },
    },
    authenticated: false,
  };

  const pendingPromise = executeSingleTarget({
    canonical: 'play',
    value: undefined,
    targetId: 'inst_connecting',
    target: unauthTarget,
    commandId: 'cmd_pre_ack',
    assignedIframeIdMap: new Map(),
    triggerPendingWakeup: () => {
      wakeupCount++;
    },
  });

  assert.equal(postedCount, 0);
  assert.equal(wakeupCount, 1);
  assert.equal(pendingCommandQueue.length, 1);

  failQueuedCommands(ERROR_CODE.DISCONNECTED, 'test cleanup');
  const result = await pendingPromise;
  assert.equal(result.ok, false);
});

test('classifyTarget classifies default, all, element, selector, and id_or_tag consistently', () => {
  assert.deepEqual(classifyTarget(null), { kind: 'default' });
  assert.deepEqual(classifyTarget(''), { kind: 'default' });
  assert.deepEqual(classifyTarget('all'), { kind: 'all' });
  assert.deepEqual(classifyTarget('#hero'), { kind: 'selector', selector: '#hero' });
  assert.deepEqual(classifyTarget('.player'), { kind: 'selector', selector: '.player' });
  assert.deepEqual(classifyTarget('inst_1'), { kind: 'id_or_tag', value: 'inst_1' });
  const fakeEl = { nodeType: 1, id: 'vid-1', getAttribute: () => null };
  assert.deepEqual(classifyTarget(fakeEl), { kind: 'element', element: fakeEl, id: 'vid-1' });
});

test('terminateInstance transitions getter-only transportState FSM without throwing TypeError', async () => {
  pendingCmds.clear();
  const fsm = createConnectionStateMachine({ transportState: TransportState.CONNECTED });
  let closed = false;
  let removedReason = null;
  const mockPort = {
    postMessage() {},
    close() {
      closed = true;
    },
  };
  const instances = new Map([
    [
      'inst_getter',
      {
        port: mockPort,
        fsm,
        get transportState() {
          return fsm.transportState;
        },
      },
    ],
  ]);

  const transport = createParentTransport({
    instanceManager: {
      instances,
      iframeToAssignedIdMap: new WeakMap(),
      removeInstance(id, reason) {
        removedReason = reason;
        instances.delete(id);
      },
    },
  });

  const cmdPromise = trackCmd('play', undefined, 'inst_getter', mockPort, 'cmd_term_1', 5000);
  transport.terminateInstance('inst_getter', 'dom_removed');
  transport.destroy();

  const res = await cmdPromise;
  assert.equal(closed, true);
  assert.equal(removedReason, 'dom_removed');
  assert.equal(fsm.transportState, TransportState.TERMINATED);
  assert.equal(res.ok, false);
  assert.equal(res.error.code, ERROR_CODE.DISCONNECTED);
});

test('ConnectionManager.terminate aborts in-flight connect timer and resolves false', async () => {
  const cm = new ConnectionManager({ timeout: 5000, fallbackToDom: false });
  const connectPromise = cm.connect({});
  cm.terminate();
  const connected = await connectPromise;
  assert.equal(connected, false);
  assert.equal(cm.fsm.transportState, TransportState.TERMINATED);
});

test('AdapterDriver and MediaSessionDriver resolveTarget return consistent shapes', () => {
  const adapterDriver = new AdapterDriver();
  adapterDriver.register({ play() {}, pause() {} }, 'ad_1');
  assert.equal(adapterDriver.resolveTarget(null)?.instanceId, 'ad_1');
  adapterDriver.register({ play() {}, pause() {} }, 'ad_2');
  assert.deepEqual(adapterDriver.resolveTarget(null), { ambiguous: true, count: 2 });

  const msDriver = new MediaSessionDriver();
  assert.equal(msDriver.resolveTarget('non_existent'), null);
});
