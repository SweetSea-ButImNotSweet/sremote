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

  manager.register('ad-1', { source: 'adapter', adapter: mockAdapter, name: 'mock-yt' });
  manager.register('dom-1', { source: 'dom', mediaType: 'video', element: mockVideo });
  manager.register('if-1', { source: 'iframe', mediaType: 'video', element: mockIframe, state: { paused: true, currentTime: 0, duration: 30 } });
  manager.assignedIframeIdMap.set('if-1', mockIframe);

  assert.equal(manager.list().length, 3);
  assert.equal(manager.list({ source: 'adapter' }).length, 1);
  assert.equal(manager.list({ source: 'dom' }).length, 1);
  assert.equal(manager.list({ source: 'iframe' }).length, 1);

  assert.equal(manager.setNote('dom-1', 'Hero video'), true);
  assert.equal(manager.toInfo('dom-1').note, 'Hero video');
  assert.equal(manager.toInfo('ad-1').source, 'adapter');
  assert.equal(manager.toInfo('ad-1').mediaState.currentTime, 12);

  assert.equal(manager.resolve(mockVideo), 'dom-1');
  assert.equal(manager.resolve(mockIframe), 'if-1');
  assert.equal(manager.tagManager.tag('ad-1', 'hero'), true);
  assert.equal(manager.tagManager.tag('dom-1', 'hero'), true);
  assert.deepEqual(manager.tagManager.getByTag('hero').sort(), ['ad-1', 'dom-1']);

  manager.removeInstance('if-1', 'test_cleanup');
  assert.equal(manager.has('if-1'), false);
  assert.equal(manager.assignedIframeIdMap.has('if-1'), false);

  manager.unregisterInstance('ad-1');
  assert.equal(manager.has('ad-1'), false);
  assert.deepEqual(manager.tagManager.getByTag('hero'), ['dom-1']);
});

test('InstanceRegistry invokes dispose hooks on unregisterInstance, removeInstance, and destroy', () => {
  const manager = createInstanceManager({ ns: 'sremote:' });
  const disposed = [];

  manager.register('a', { source: 'adapter', dispose: () => disposed.push('a') });
  manager.register('b', { source: 'dom', dispose: () => disposed.push('b') });
  manager.register('c', { source: 'iframe', dispose: () => disposed.push('c') });

  assert.equal(manager.unregisterInstance('a'), true);
  assert.equal(manager.unregisterInstance('a'), false);
  assert.deepEqual(disposed, ['a']);

  manager.removeInstance('b', 'dom_removed');
  assert.deepEqual(disposed, ['a', 'b']);

  manager.destroy();
  assert.deepEqual(disposed, ['a', 'b', 'c']);
  assert.equal(manager.list().length, 0);
});
