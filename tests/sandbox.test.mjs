import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

await import('../demo/sdkless-sandbox/script.js');
const { TOTAL_SLOTS, formatTime, buildSlotPanelHtml, renderSlotPanels } = globalThis.__SREMOTE_SANDBOX__;

describe('sdkless-sandbox index.html & dynamic slot generation', () => {
  it('index.html has empty #slots-grid container and no hardcoded slot panels', () => {
    const html = fs.readFileSync(path.join(rootDir, 'demo/sdkless-sandbox/index.html'), 'utf-8');
    assert.match(html, /<div class="slots-grid" id="slots-grid"><\/div>/);
    assert.equal(html.includes('<section class="slot-panel"'), false);
  });

  it('renderSlotPanels(6) generates 6 unique slot panels with all expected IDs and attributes', () => {
    const mockContainer = { innerHTML: '' };
    const html = renderSlotPanels(TOTAL_SLOTS, mockContainer);

    assert.equal(TOTAL_SLOTS, 6);
    assert.equal(mockContainer.innerHTML, html);

    const sectionMatches = html.match(/<section class="slot-panel"/g) ?? [];
    assert.equal(sectionMatches.length, 6);

    const idMatches = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    const uniqueIds = new Set(idMatches);
    assert.equal(uniqueIds.size, idMatches.length, 'All generated element IDs must be unique');

    const expectedPrefixes = [
      'slot-panel-',
      'slot-heading-',
      'badge-',
      'form-',
      'url-input-',
      'load-btn-',
      'iframe-container-',
      'placeholder-',
      'seek-range-',
      'time-val-',
      'controls-',
      'toggle-btn-',
      'seek-back-btn-',
      'seek-fwd-btn-',
      'mute-btn-',
      'pip-btn-',
      'fs-btn-',
      'vol-range-',
      'vol-val-',
      'rate-select-',
      'status-panel-',
      'conn-state-',
      'media-state-',
    ];

    for (let i = 1; i <= 6; i++) {
      for (const prefix of expectedPrefixes) {
        assert.equal(uniqueIds.has(`${prefix}${i}`), true, `Missing ID ${prefix}${i}`);
      }
      assert.equal(html.includes(`aria-labelledby="slot-heading-${i}"`), true);
      assert.equal(html.includes(`data-i18n-params='{"number":${i}}'`), true);
    }

    assert.equal(html.includes('aria-live="polite"'), true);

    const slot1 = buildSlotPanelHtml(1);
    assert.equal(slot1.includes('value="../../docs/demo-frames/sample-player.html"'), true);
    assert.equal(slot1.includes('data-i18n="slot.placeholder_slot1"'), true);

    for (let i = 2; i <= 6; i++) {
      const slotN = buildSlotPanelHtml(i);
      assert.equal(slotN.includes('value=""'), true);
      assert.equal(slotN.includes('data-i18n="slot.placeholder_empty"'), true);
    }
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

  it('formats under 10 minutes without leading zero on minutes', () => {
    assert.equal(formatTime(70, 350), '1:10');
    assert.equal(formatTime(599, 599), '9:59');
  });

  it('formats 10 minutes to under 1 hour with 2-digit minutes', () => {
    assert.equal(formatTime(70, 650), '01:10');
    assert.equal(formatTime(650, 650), '10:50');
  });

  it('formats 1 hour to under 10 hours with 1-digit hours', () => {
    assert.equal(formatTime(70, 3600), '0:01:10');
    assert.equal(formatTime(6650, 6650), '1:50:50');
  });

  it('pads multi-digit hours when duration >= 10h or >= 100h', () => {
    assert.equal(formatTime(4200, 36000), '01:10:00');
    assert.equal(formatTime(4200, 360000), '001:10:00');
  });
});
