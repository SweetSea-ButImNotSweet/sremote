import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  READY2USE_PROVIDERS,
  getProviderPresets,
  translateComments,
  generateReady2UseSnippet,
  resolveJsSnippet,
  formatTime,
} from '../docs/.vitepress/playground/recipesData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const platformsJson = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../docs/recipes/platforms.json'), 'utf-8'),
);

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
    const mockFiles = {
      '../../recipes/youtube/sdk.js': "import { sremote } from '/packages/wrapper/src/index.js';\nsremote.play();",
    };
    const out = resolveJsSnippet('youtube', 'sdk', 'en', mockFiles);
    assert.match(out, /import \{ sremote \} from "@sremote\/sdk";/);
    assert.ok(!out.includes('/packages/wrapper/'));
  });

  it('getProviderPresets covers all non-html5 platforms in platforms.json', () => {
    const presets = getProviderPresets('example.com');
    assert.equal(presets.twitch.parent, 'example.com');
    for (const p of platformsJson.platforms) {
      if (p.id === 'html5') continue;
      assert.ok(presets[p.id], `Missing provider preset for ${p.id}`);
      assert.ok(READY2USE_PROVIDERS[p.id], `Missing ready2use snippet config for ${p.id}`);
    }
  });
});
