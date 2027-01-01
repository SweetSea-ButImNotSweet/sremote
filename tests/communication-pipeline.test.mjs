import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { AdapterDriver } from '../packages/sdk/src/drivers/adapter.js';
import { BridgeDriver } from '../packages/sdk/src/drivers/bridge.js';
import { ERROR_CODE, ok } from '../packages/shared/src/index.js';
import { classifyTarget, ConnectionStateMachine, InstanceManager, TransportState } from '../packages/shared/src/internal.js';
import { ConnectionManager } from '../packages/sdk/src/connection-manager.js';
import { createHostBridge } from '../packages/userscript/src/parent/host-bridge.js';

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
globalThis.document ??= { addEventListener() {}, removeEventListener() {} };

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

test('BridgeDriver.execute and invoke forward commandId to host bridge and do not expose emit()', async () => {
  let receivedInvoke = null;
  const hostKey = '__SREMOTE_HOST__';
  const prev = globalThis[hostKey];

  globalThis[hostKey] = {
    getCapabilities() {
      return { host: 'electron', version: '6.0.0', logLevel: 1 };
    },
    subscribe() {
      return () => {};
    },
    async invoke(method, payload, context) {
      receivedInvoke = { method, payload, context };
      return ok(true, { method });
    },
  };

  try {
    const driver = new BridgeDriver({ passkey: 'secret' });
    assert.equal(typeof driver.emit, 'undefined');
    assert.equal(typeof driver.call, 'undefined');
    assert.deepEqual(driver.getCapabilities(), { host: 'electron', version: '6.0.0', logLevel: 1 });

    const res = await driver.execute({ action: 'play', target: 'inst_1', commandId: 'cmd_bridge_99' });
    assert.equal(res.ok, true);
    assert.deepEqual(receivedInvoke, { method: 'play', payload: null, context: { targetId: 'inst_1', passkey: 'secret', commandId: 'cmd_bridge_99' } });

    const removeRes = await driver.invoke('instances.remove', null, { targetId: 'inst_1' });
    assert.equal(removeRes.ok, true);
    assert.deepEqual(receivedInvoke, { method: 'instances.remove', payload: null, context: { targetId: 'inst_1', passkey: 'secret', commandId: null } });
  } finally {
    if (prev === undefined) {
      delete globalThis[hostKey];
    } else {
      globalThis[hostKey] = prev;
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

test('classifyTarget classifies default, element, selector, tag, and adapter consistently', () => {
  assert.deepEqual(classifyTarget(null), { kind: 'default' });
  assert.deepEqual(classifyTarget(''), { kind: 'default' });
  assert.deepEqual(classifyTarget('all'), { kind: 'tag', value: 'all' });
  assert.deepEqual(classifyTarget('#hero'), { kind: 'selector', selector: '#hero' });
  assert.deepEqual(classifyTarget('.player'), { kind: 'selector', selector: '.player' });
  assert.deepEqual(classifyTarget('hero'), { kind: 'tag', value: 'hero' });
  const fakeEl = { nodeType: 1, id: 'vid-1', getAttribute: () => null };
  assert.deepEqual(classifyTarget(fakeEl), { kind: 'element', element: fakeEl });
  const fakeAdapter = { play() {} };
  assert.deepEqual(classifyTarget(fakeAdapter), { kind: 'adapter', adapter: fakeAdapter });
});

test('terminateInstance transitions getter-only transportState FSM without throwing TypeError', async () => {
  pendingCmds.clear();
  const fsm = new ConnectionStateMachine({ transportState: TransportState.CONNECTED });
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

test('resolveTarget + AdapterDriver inspect() follow unified target resolution contract', async () => {
  const { resolveTarget } = await import('../packages/shared/src/internal.js');
  const adapterDriver = new AdapterDriver();
  const ad1 = { play() {}, pause() {}, getState: () => ({ paused: true, currentTime: 5, duration: 20 }) };
  const ad2 = { play() {}, pause() {} };
  adapterDriver.register(ad1, 'hero');
  const ctx = { instanceManager: adapterDriver.instanceManager, scanDOM: false };
  assert.equal(resolveTarget(null, ctx)?.targetKey, ad1);
  assert.equal(resolveTarget('hero', ctx)?.targetKey, ad1);
  assert.equal(resolveTarget(ad1, ctx)?.targetKey, ad1);
  assert.equal(adapterDriver.inspect('hero')?.state?.currentTime, 5);
  assert.equal(adapterDriver.inspect('hero')?.capabilities?.play, true);

  adapterDriver.register(ad2);
  assert.deepEqual(resolveTarget(null, ctx), { ambiguous: true, count: 2 });
  adapterDriver.destroy();
});

test('createMediaSessionHook captures setActionHandler and runs via actions.runMediaSession', async () => {
  const { createMediaSessionHook } = await import('../packages/userscript/src/iframe/mediasession-core.js');
  const { actions } = await import('../packages/shared/src/public.js');
  let playCalled = 0;
  const handlers = new Map();
  const fakeMediaSession = {
    playbackState: 'paused',
    metadata: { title: 'Test Track', artist: 'Test Artist', album: '' },
    setActionHandler() {},
  };

  const unhook = createMediaSessionHook({ mediaSession: fakeMediaSession, handlers });
  fakeMediaSession.setActionHandler('play', () => {
    playCalled += 1;
  });
  assert.equal(handlers.has('play'), true);

  const mockSession = {
    invoke: async action => {
      const fn = handlers.get(action);
      if (!fn) return false;
      await fn({ action });
      return true;
    },
  };
  const playRes = await actions.runMediaSession(mockSession, 'play', undefined, { validated: true });
  assert.equal(playRes.ok, true);
  assert.equal(playCalled, 1);

  const volumeRes = await actions.runMediaSession(mockSession, 'volume', 0.5, { validated: true });
  assert.equal(volumeRes.ok, false);
  assert.equal(volumeRes.error.code, ERROR_CODE.UNSUPPORTED_ACTION);

  unhook();
});

test('SRemoteClient skips DomDriver when scanDOM is false and delivers adapter events in 1 hop', async () => {
  const { createSRemote } = await import('../packages/sdk/src/client.js');
  const client = createSRemote({ scanDOM: false, timeout: 50 });
  const receivedEvents = [];

  client.on('play', evt => receivedEvents.push(evt));

  let played = false;
  const rawAdapter = {
    play() {
      played = true;
      this.emit('play');
    },
    pause() {},
  };
  const handle = client.adapters.register(rawAdapter, 'ad_1hop');
  client.instances.list();

  const res = await handle.play();
  assert.equal(res.ok, true);
  assert.equal(played, true);
  assert.equal(receivedEvents.length >= 1, true);
  assert.equal(receivedEvents[0].target, rawAdapter);

  client.destroy();
});

test('ParentKernel transitions standby -> active -> destroyed and HostBridge enforces auth', async () => {
  globalThis.location ??= { hostname: 'example.com', origin: 'https://example.com', href: 'https://example.com/' };
  const { createParentKernel } = await import('../packages/userscript/src/parent/kernel.js');
  const instanceManager = new InstanceManager();
  const kernel = createParentKernel({ instanceManager, validateDomainAccess: key => key === 'valid-key' });

  try {
    assert.equal(kernel.state, 'standby');

    let cleanedUp = false;
    kernel.onDestroy(() => {
      cleanedUp = true;
    });

    const silentLogger = { level: 1, scope: () => ({ log: () => {}, warn: () => {}, error: () => {} }) };
    const bridge = createHostBridge({ kernel, logger: silentLogger, version: '6.0.0' });
    assert.deepEqual(bridge.getCapabilities(), { host: 'userscript', version: '6.0.0', logLevel: 1 });

    const denied = await bridge.invoke('instances.list', null, { passkey: 'wrong' });
    assert.equal(denied.ok, false);
    assert.equal(denied.error.code, ERROR_CODE.AUTH_FAILED);

    const helloRes = await bridge.invoke('lifecycle.hello', { trackParent: false }, { passkey: 'valid-key' });
    assert.equal(helloRes.ok, true);
    assert.equal(helloRes.data, true);
    assert.equal(kernel.state, 'active');

    const lockRes = await bridge.invoke('lifecycle.lock', null, { passkey: 'session-key' });
    assert.equal(lockRes.ok, true);
    assert.equal(kernel.sessionManager.isLocked, true);

    kernel.destroy();
    assert.equal(kernel.state, 'destroyed');
    assert.equal(cleanedUp, true);
    assert.equal(kernel.activate(), false);
  } finally {
    kernel.destroy();
  }
});

test('resolveTarget resolves string targets via tag first, then falls back to querySelector', async () => {
  const { DomDriver, normalizeTarget, resolveTarget } = await import('../packages/shared/src/internal.js');
  const prevDocument = globalThis.document;
  const videoEl = { nodeType: 1, tagName: 'VIDEO', src: 'https://example.com/a.mp4', play() {}, pause() {} };
  const taggedEl = { nodeType: 1, tagName: 'VIDEO', src: 'https://example.com/tagged.mp4', play() {}, pause() {} };

  globalThis.document = {
    querySelector: sel => (sel === 'video' ? videoEl : null),
    querySelectorAll: sel => (sel === 'video' ? [videoEl] : []),
    getElementById: () => null,
  };

  try {
    const normalized = normalizeTarget('video');
    assert.equal(normalized.tag, 'video');
    assert.equal(normalized.selector, 'video');
    assert.equal(normalized.element, videoEl);

    const mgr = new InstanceManager();
    const driver = new DomDriver({ instanceManager: mgr, autoTrack: false });

    // No tag registered -> falls back to querySelector('video')
    const fallbackResolved = resolveTarget('video', { instanceManager: mgr, scanDOM: true });
    assert.equal(fallbackResolved?.instance, videoEl);
    assert.equal(driver.inspect(fallbackResolved)?.capabilities?.play, true);
    assert.equal(driver.inspect(fallbackResolved)?.state?.src, 'https://example.com/a.mp4');

    // Tag 'video' registered -> tag wins over querySelector('video')
    mgr.register(taggedEl, { source: 'dom', element: taggedEl });
    mgr.tagManager.tag(taggedEl, 'video');
    const tagResolved = resolveTarget('video', { instanceManager: mgr, scanDOM: true });
    assert.equal(tagResolved?.instance, taggedEl);

    driver.destroy();
  } finally {
    if (prevDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = prevDocument;
    }
  }
});

test('createSRemote({ scanDOM: false }) disables DomDriver and BridgeDriver, and SDK never hooks navigator.mediaSession', async () => {
  const { createSRemote } = await import('../packages/sdk/src/client.js');
  const { HOST_BRIDGE_KEY } = await import('../packages/shared/src/public.js');
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const prevBridge = globalThis[HOST_BRIDGE_KEY];
  const originalSetActionHandler = () => {};

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaSession: {
        playbackState: 'playing',
        metadata: { title: 'Test' },
        setActionHandler: originalSetActionHandler,
      },
    },
  });
  globalThis[HOST_BRIDGE_KEY] = {
    getCapabilities: () => ({ host: 'userscript', version: '6.0.0' }),
    invoke: async () => ({ ok: true, data: null, error: null }),
    subscribe: () => () => {},
  };

  try {
    const client = createSRemote({ scanDOM: false, timeout: 50 });
    assert.deepEqual(client.options.driverPriority, ['adapter', 'dom', 'bridge']);
    assert.equal(globalThis.navigator.mediaSession.setActionHandler, originalSetActionHandler);
    assert.equal(client.isUserscriptAvailable(), false);
    client.destroy();
  } finally {
    if (prevBridge === undefined) {
      delete globalThis[HOST_BRIDGE_KEY];
    } else {
      globalThis[HOST_BRIDGE_KEY] = prevBridge;
    }
    if (prevDescriptor) {
      Object.defineProperty(globalThis, 'navigator', prevDescriptor);
    } else {
      delete globalThis.navigator;
    }
  }
});

test('FluentGroupInstance resolves tagged adapters via item.target instead of stale instanceId', async () => {
  const { createSRemote } = await import('../packages/sdk/src/client.js');
  const client = createSRemote({ scanDOM: false, timeout: 50 });
  const played = [];

  client.adapters.register({ play: () => played.push('a1'), pause() {} }, 'hero');
  client.adapters.register({ play: () => played.push('a2'), pause() {} }, 'hero');

  await client.all('hero').play();
  assert.deepEqual(played.sort(), ['a1', 'a2']);

  client.destroy();
});

test('FluentInstance encapsulates internals, supports rpc() chaining, and cleans up listeners on destroy()', async () => {
  const { createSRemote } = await import('../packages/sdk/src/client.js');
  const client = createSRemote({ scanDOM: false, timeout: 50 });
  const adapter = { play() {}, pause() {} };
  const handle = client.adapters.register(adapter, 'encap');

  assert.equal(Object.keys(handle).length, 0);
  const protoUnderscore = [
    ...Object.getOwnPropertyNames(Object.getPrototypeOf(handle)),
    ...Object.getOwnPropertyNames(Object.getPrototypeOf(Object.getPrototypeOf(handle))),
  ].filter(name => name.startsWith('_'));
  assert.deepEqual(protoUnderscore, []);
  assert.equal(handle.target, adapter);
  assert.equal(handle.lenient().rpc('customPing'), handle);

  let count = 0;
  const handler = () => {
    count += 1;
  };
  handle.on('play', handler);
  client.emit('play', { target: adapter });
  assert.equal(count, 1);

  await handle.destroy();
  client.emit('play', { target: adapter });
  assert.equal(count, 1);

  client.destroy();
});

test('FluentGroupInstance.off() unbinds listeners registered via FluentGroupInstance.on()', async () => {
  const { createSRemote } = await import('../packages/sdk/src/client.js');
  const client = createSRemote({ scanDOM: false, timeout: 50 });
  const a1 = { play() {}, pause() {} };
  const a2 = { play() {}, pause() {} };
  client.adapters.register(a1, 'grp');
  client.adapters.register(a2, 'grp');

  const group = client.all('grp');
  let calls = 0;
  const handler = () => {
    calls += 1;
  };

  group.on('play', handler);
  client.emit('play', { target: a1 });
  client.emit('play', { target: a2 });
  assert.equal(calls, 2);

  group.off('play', handler);
  client.emit('play', { target: a1 });
  client.emit('play', { target: a2 });
  assert.equal(calls, 2);

  client.destroy();
});

test('captureMediaSnapshot populates qualities and subtitles in state', async () => {
  const { readSnapshot } = await import('../packages/shared/src/internal.js');
  const adapterSnap = readSnapshot({
    getState: () => ({ paused: true, currentTime: 0, duration: 10, qualities: ['1080p', '720p'], subtitles: [{ id: 'en', label: 'English' }] }),
  });
  assert.deepEqual(adapterSnap.qualities, ['1080p', '720p']);
  assert.deepEqual(adapterSnap.subtitles, [{ id: 'en', label: 'English' }]);

  const domSnap = readSnapshot({
    paused: true,
    currentTime: 0,
    duration: 10,
    textTracks: [{ id: 'vi', label: 'Vietnamese', language: 'vi', kind: 'subtitles', mode: 'showing' }],
  });
  assert.deepEqual(domSnap.subtitles, [{ id: 'vi', label: 'Vietnamese', language: 'vi', kind: 'subtitles', mode: 'showing' }]);
});
