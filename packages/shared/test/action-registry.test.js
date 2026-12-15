import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTION_REGISTRY, ACTION_MATRIX, SREMOTE_ACTIONS, actions, ERROR_CODE } from '../src/index.js';

test('ACTION_REGISTRY stays 1:1 with ACTION_MATRIX and SREMOTE_ACTIONS', () => {
  const regKeys = Object.keys(ACTION_REGISTRY).sort();
  const matrixKeys = Object.keys(ACTION_MATRIX).sort();
  const constVals = Object.values(SREMOTE_ACTIONS).sort();

  assert.deepEqual(regKeys, matrixKeys, 'ACTION_REGISTRY and ACTION_MATRIX must share exact canonical keys');
  assert.deepEqual(regKeys, constVals, 'SREMOTE_ACTIONS values must derive 1:1 from ACTION_REGISTRY');
});

test('actions.resolve maps SRemote aliases and HTML5 aliases to canonical IDs', () => {
  assert.equal(actions.resolve('play'), 'play');
  assert.equal(actions.resolve('seekTo'), 'seekTo');
  assert.equal(actions.resolve('seekto'), 'seekTo');
  assert.equal(actions.resolve('currentTime'), 'seekTo');
  assert.equal(actions.resolve('muted'), 'mute');
  assert.equal(actions.resolve('playbackRate'), 'speed');
  assert.equal(actions.resolve('rate'), 'speed');
  assert.equal(actions.resolve('requestPictureInPicture'), 'enterPip');
  assert.equal(actions.resolve('requestFullscreen'), 'enterFullscreen');
  assert.equal(actions.resolve('nexttrack'), 'next');
  assert.equal(actions.resolve('previoustrack'), 'previous');
  assert.equal(actions.resolve('nonExistentAction'), null);
});

test('actions.run enforces strict argument validation and returns ActionResult', async () => {
  let called = false;
  const adapter = actions.wrapAdapter({
    setVolume() {
      called = true;
    },
    seekTo() {
      called = true;
    },
    setPlaybackRate() {
      called = true;
    },
    setMuted() {
      called = true;
    },
    setRepeat() {
      called = true;
    },
    load() {
      called = true;
    },
  });

  const invalidCases = [
    ['volume', 1.5],
    ['volume', -0.1],
    ['volume', '0.5'],
    ['seek', '10'],
    ['seekTo', -2],
    ['speed', 0],
    ['speed', 32],
    ['mute', 'true'],
    ['repeat', 'forever'],
    ['load', ''],
  ];

  for (const [act, val] of invalidCases) {
    const res = await actions.run(adapter, act, val);
    assert.equal(res.ok, false, `${act}(${JSON.stringify(val)}) must fail`);
    assert.equal(res.error?.code, ERROR_CODE.INVALID_ARGUMENT, `${act}(${JSON.stringify(val)}) must return INVALID_ARGUMENT`);
  }

  assert.equal(called, false, 'Adapter methods must never be invoked when validation fails');

  const unknownRes = await actions.run(adapter, 'doesNotExist');
  assert.equal(unknownRes.ok, false);
  assert.equal(unknownRes.error?.code, ERROR_CODE.UNKNOWN_ACTION);

  const validRes = await actions.run(adapter, 'volume', 0.75);
  assert.equal(validRes.ok, true);
  assert.equal(validRes.action, 'volume');
  assert.equal(validRes.error, null);
  assert.equal(called, true);
});

test('actions.can evaluates direct, polyfill, DOM fallback, and raw mode from registry', () => {
  const minimalAdapter = actions.wrapAdapter({
    play() {},
    pause() {},
    setVolume() {},
  });

  assert.equal(actions.can(minimalAdapter, 'play'), true);
  assert.equal(actions.can(minimalAdapter, 'toggle'), true, 'toggle satisfied via play+pause polyfill');
  assert.equal(actions.can(minimalAdapter, 'stop'), true, 'stop satisfied via pause polyfill');
  assert.equal(actions.can(minimalAdapter, 'muted'), true, 'mute satisfied via setVolume polyfill');
  assert.equal(actions.can(minimalAdapter, 'seekToLive'), false);

  const rawAdapter = actions.wrapAdapter({
    mode: 'raw',
    play() {},
    pause() {},
  });
  assert.equal(actions.can(rawAdapter, 'toggle'), false, 'raw mode disables polyfills');
  assert.equal(actions.can(rawAdapter, 'stop'), false, 'raw mode disables polyfills');
});
