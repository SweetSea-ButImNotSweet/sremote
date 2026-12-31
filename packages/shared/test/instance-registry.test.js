import assert from 'node:assert/strict';
import test from 'node:test';
import { createInstanceManager } from '../src/instance-manager.js';

test('InstanceRegistry unifies adapter, dom, and iframe entries with toInfo, filter, note, and resolve', () => {
  const manager = createInstanceManager({ ns: 'sremote:' });

  const mockAdapter = {
    name: 'mock-yt',
    play() {},
    pause() {},
    getState: () => ({ paused: false, currentTime: 12, duration: 100, volume: 0.8, muted: false }),
  };
  const mockVideo = { nodeType: 1, tagName: 'VIDEO', id: 'vid-1', paused: true, currentTime: 5, duration: 60, volume: 1, muted: false, getAttribute: () => null };
  const mockIframe = { nodeType: 1, tagName: 'IFRAME', id: 'frm-1', getAttribute: () => null };

  manager.register(mockAdapter, { source: 'adapter', adapter: mockAdapter, name: 'mock-yt' });
  manager.register(mockVideo, { source: 'dom', mediaType: 'video', element: mockVideo });
  manager.register(mockIframe, { source: 'iframe', mediaType: 'video', element: mockIframe, state: { paused: true, currentTime: 0, duration: 30 } });

  assert.equal(manager.list().length, 3);
  assert.equal(manager.list({ source: 'adapter' }).length, 1);
  assert.equal(manager.list({ source: 'dom' }).length, 1);
  assert.equal(manager.list({ source: 'iframe' }).length, 1);

  assert.equal(manager.setNote(mockVideo, 'Hero video'), true);
  assert.equal(manager.toInfo(mockVideo).note, 'Hero video');
  assert.equal(manager.toInfo(mockAdapter).source, 'adapter');
  assert.equal(manager.toInfo(mockAdapter).mediaState.currentTime, 12);

  assert.equal(manager.resolve(mockVideo), mockVideo);
  assert.equal(manager.resolve(mockIframe), mockIframe);
  assert.equal(manager.tagManager.tag(mockAdapter, 'hero'), true);
  assert.equal(manager.tagManager.tag(mockVideo, 'hero'), true);
  assert.deepEqual(manager.tagManager.getByTag('hero'), [mockAdapter, mockVideo]);

  manager.removeInstance(mockIframe, 'test_cleanup');
  assert.equal(manager.has(mockIframe), false);

  manager.unregisterInstance(mockAdapter);
  assert.equal(manager.has(mockAdapter), false);
  assert.deepEqual(manager.tagManager.getByTag('hero'), [mockVideo]);
});

test('InstanceRegistry invokes dispose hooks on unregisterInstance, removeInstance, and destroy', () => {
  const manager = createInstanceManager({ ns: 'sremote:' });
  const disposed = [];
  const a = { name: 'a' };
  const b = { nodeType: 1, tagName: 'VIDEO' };
  const c = { nodeType: 1, tagName: 'IFRAME' };

  manager.register(a, { source: 'adapter', dispose: () => disposed.push('a') });
  manager.register(b, { source: 'dom', dispose: () => disposed.push('b') });
  manager.register(c, { source: 'iframe', dispose: () => disposed.push('c') });

  assert.equal(manager.unregisterInstance(a), true);
  assert.equal(manager.unregisterInstance(a), false);
  assert.deepEqual(disposed, ['a']);

  manager.removeInstance(b, 'dom_removed');
  assert.deepEqual(disposed, ['a', 'b']);

  manager.destroy();
  assert.deepEqual(disposed, ['a', 'b', 'c']);
  assert.equal(manager.list().length, 0);
});
