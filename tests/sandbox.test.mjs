import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

import { formatTime } from '../docs/.vitepress/playground/recipesData.js';

describe('VitePress SdklessSandbox component & pages', () => {
  it('SdklessSandbox.vue, EN/VI pages, and sample-player.html exist with 6 slots', () => {
    const vueSrc = fs.readFileSync(path.join(rootDir, 'docs/.vitepress/components/SdklessSandbox.vue'), 'utf-8');
    assert.match(vueSrc, /const TOTAL_SLOTS = 6;/);
    assert.match(vueSrc, /withBase\('\/demo-frames\/sample-player\.html'\)/);
    assert.match(vueSrc, /sremote:driver:ready/);
    assert.equal(fs.existsSync(path.join(rootDir, 'docs/sdkless-demo.md')), true);
    assert.equal(fs.existsSync(path.join(rootDir, 'docs/vi/sdkless-demo.md')), true);
    assert.equal(fs.existsSync(path.join(rootDir, 'docs/public/demo-frames/sample-player.html')), true);
  });
});

describe('formatTime() edge cases', () => {
  it('handles invalid, negative, NaN, and zero inputs', () => {
    assert.equal(formatTime(0), '0:00');
    assert.equal(formatTime(-5), '0:00');
    assert.equal(formatTime(Number.NaN), '0:00');
    assert.equal(formatTime(undefined), '0:00');
    assert.equal(formatTime(null), '0:00');
  });

  it('formats mm:ss across seconds and minutes', () => {
    assert.equal(formatTime(70), '1:10');
    assert.equal(formatTime(599), '9:59');
    assert.equal(formatTime(650), '10:50');
    assert.equal(formatTime(4200), '70:00');
  });
});
