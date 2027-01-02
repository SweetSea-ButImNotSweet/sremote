import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { formatTime, generateReady2UseSnippet, getProviderPresets, READY2USE_PROVIDERS, resolveJsSnippet, translateComments } from '../docs/.vitepress/playground/recipesData.js';
import { applyMediaState, executeFluentAction, formatActionError, matchesTarget } from '../docs/.vitepress/playground/sremoteSession.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const platformsJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../docs/recipes/platforms.json'), 'utf-8'));

describe('playground recipesData helpers', () => {
  it('formatTime handles valid, zero, negative, NaN, and Infinity values', () => {
    assert.equal(formatTime(0), '0:00');
    assert.equal(formatTime(65), '1:05');
    assert.equal(formatTime(-5), '0:00');
    assert.equal(formatTime(NaN), '0:00');
    assert.equal(formatTime(Infinity), '0:00');
  });

  it('translateComments replaces [cmt_*] markers for vi and en', () => {
    const sample = '// [cmt_install_ready2use]\nconst x = 1;';
    const viOut = translateComments(sample, 'vi');
    const enOut = translateComments(sample, 'en');
    assert.ok(!viOut.includes('[cmt_install_ready2use]'));
    assert.ok(!enOut.includes('[cmt_install_ready2use]'));
    assert.notEqual(viOut, enOut);
  });

  it('generateReady2UseSnippet builds valid @sremote/ready2use import and mount code', () => {
    const snippet = generateReady2UseSnippet('youtube', 'en');
    assert.match(snippet, /import \{ youtube \} from '@sremote\/ready2use';/);
    assert.match(snippet, /youtube\.mount\('#player-mount-point'/);
    assert.ok(!snippet.includes('[cmt_'));
  });

  it('resolveJsSnippet normalizes legacy /packages/wrapper/src/index.js imports', () => {
    const mockFiles = { '../../recipes/youtube/sdk.js': "import { sremote } from '/packages/wrapper/src/index.js';\nsremote.play();" };
    const out = resolveJsSnippet('youtube', 'sdk', 'en', mockFiles);
    assert.match(out, /import \{ sremote \} from "@sremote\/sdk";/);
    assert.ok(!out.includes('/packages/wrapper/'));
  });

  it('getProviderPresets covers all non-html5 platforms in platforms.json', () => {
    const presets = getProviderPresets('example.com');
    assert.equal(presets.twitch.twitch_parent, 'example.com');
    for (const p of platformsJson.platforms) {
      if (p.id === 'html5') continue;
      assert.ok(presets[p.id], `Missing provider preset for ${p.id}`);
      assert.ok(READY2USE_PROVIDERS[p.id], `Missing ready2use snippet config for ${p.id}`);
    }
  });
});

describe('sremoteSession core helpers', () => {
  it('matchesTarget matches element, contentWindow, and adapter references', () => {
    const fakeWindow = { id: 'win' };
    const fakeElement = { contentWindow: fakeWindow };
    const fakeAdapter = { play: () => {} };

    assert.equal(matchesTarget({ element: fakeElement }, fakeElement), true);
    assert.equal(matchesTarget({ target: fakeWindow }, fakeElement), true);
    assert.equal(matchesTarget({ target: fakeAdapter }, fakeElement, fakeAdapter), true);
    assert.equal(matchesTarget({ target: {} }, fakeElement, fakeAdapter), false);
    assert.equal(matchesTarget({}, fakeElement), false);
  });

  it('applyMediaState updates fields and respects isSeeking guard', () => {
    const state = { paused: true, currentTime: 12, duration: 100, volume: 1, muted: false, playbackRate: 1, isLive: false };
    applyMediaState(state, { paused: false, currentTime: 40, duration: 240, volume: 0.5, muted: true, playbackRate: 1.5, isLive: true }, { isSeeking: true });
    assert.equal(state.paused, false);
    assert.equal(state.currentTime, 12);
    assert.equal(state.duration, 240);
    assert.equal(state.volume, 0.5);
    assert.equal(state.muted, true);
    assert.equal(state.playbackRate, 1.5);
    assert.equal(state.isLive, true);

    applyMediaState(state, { currentTime: 45 }, { isSeeking: false });
    assert.equal(state.currentTime, 45);
  });

  it('executeFluentAction normalizes ActionResult and catches errors', async () => {
    const okController = {
      lenient: () => okController,
      play: async () => ({ ok: true, data: { playing: true }, error: null }),
    };
    const okResult = await executeFluentAction(okController, 'play');
    assert.equal(okResult.ok, true);

    const failController = {
      lenient: () => failController,
      play: async () => ({ ok: false, data: null, error: { code: 'NOT_ALLOWED_ERROR', message: 'Blocked' } }),
    };
    const failResult = await executeFluentAction(failController, 'play');
    assert.equal(failResult.ok, false);
    assert.equal(formatActionError(failResult.error), '[NOT_ALLOWED_ERROR] Blocked');

    const missingResult = await executeFluentAction(okController, 'nonExistent');
    assert.equal(missingResult.ok, false);
    assert.equal(missingResult.error.code, 'UNSUPPORTED_ACTION');
  });
});
