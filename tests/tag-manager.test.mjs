import test from 'node:test';
import assert from 'node:assert/strict';
import { createInstanceManager, createTagManager } from '../packages/shared/src/index.js';

test('TagManager supports 1-to-N tagging, resolution, untagging, and cleanup', () => {
  const manager = createInstanceManager();
  const { instances, tagManager } = manager;

  instances.set('inst_1', { location: 'https://a.test', mediaType: 'video' });
  instances.set('inst_2', { location: 'https://b.test', mediaType: 'audio' });
  instances.set('inst_3', { location: 'https://c.test', mediaType: 'video' });

  // 1-to-N tagging
  assert.equal(tagManager.tag('inst_1', 'feed'), true);
  assert.equal(tagManager.tag('inst_2', 'feed'), true);
  assert.equal(tagManager.tag('inst_2', 'bgm'), true);

  assert.deepEqual(tagManager.getByTag('feed'), ['inst_1', 'inst_2']);
  assert.deepEqual(tagManager.getByTag('bgm'), ['inst_2']);
  assert.deepEqual(tagManager.getTags('inst_2'), ['feed', 'bgm']);

  // Target resolution (tag, internal id, 'all', unknown)
  assert.deepEqual(tagManager.resolve('feed'), ['inst_1', 'inst_2']);
  assert.deepEqual(tagManager.resolve('inst_3'), ['inst_3']);
  assert.deepEqual(tagManager.resolve('all'), ['inst_1', 'inst_2', 'inst_3']);
  assert.deepEqual(tagManager.resolve('nonexistent'), []);

  // Selective untagging
  assert.equal(tagManager.untag('feed', 'inst_1'), true);
  assert.deepEqual(tagManager.getByTag('feed'), ['inst_2']);

  // Cleanup when instance is removed
  manager.removeInstance('inst_2', 'test_cleanup');
  assert.deepEqual(tagManager.getByTag('feed'), []);
  assert.deepEqual(tagManager.getByTag('bgm'), []);
});

test('TagManager syncs data-sremote-tag and pending element tags', () => {
  const instances = new Map();
  const tm = createTagManager({ instances });

  const mockEl = {
    nodeType: 1,
    getAttribute: name => (name === 'data-sremote-tag' ? 'hero, bgm' : null),
  };

  // Pre-tag before instance connects
  assert.equal(tm.tag(mockEl, 'pre_tagged'), true);

  instances.set('inst_dom_1', { iframeEl: mockEl });
  tm.syncElement('inst_dom_1', mockEl);

  assert.deepEqual(tm.getByTag('hero'), ['inst_dom_1']);
  assert.deepEqual(tm.getByTag('bgm'), ['inst_dom_1']);
  assert.deepEqual(tm.getByTag('pre_tagged'), ['inst_dom_1']);
});
