import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getFiles, compareDocDirs, auditDocsSync } from '../scripts/audit-docs-sync.js';
import { collectMarkdownFiles, collectDocFiles, runApiDocsAudit } from '../scripts/check-api-docs.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sremote-docs-test-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function writeTempFile(baseDir, relPath, content = '# doc\n') {
  const full = path.join(baseDir, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, 'utf-8');
}

describe('audit-docs-sync.js helpers', () => {
  it('getFiles returns [] when directory does not exist', () => {
    assert.deepEqual(getFiles(path.join(os.tmpdir(), 'non-existent-sremote-dir-xyz')), []);
  });

  it('compareDocDirs detects 1:1 sync and mismatches', () => {
    withTempDir(tmp => {
      writeTempFile(tmp, 'en/intro.md');
      writeTempFile(tmp, 'en/nested/setup.md');
      writeTempFile(tmp, 'vi/intro.md');
      writeTempFile(tmp, 'vi/nested/setup.md');

      const synced = compareDocDirs(path.join(tmp, 'en'), path.join(tmp, 'vi'));
      assert.equal(synced.enExists, true);
      assert.equal(synced.viExists, true);
      assert.equal(synced.inSync, true);
      assert.deepEqual(synced.missingInEn, []);
      assert.deepEqual(synced.missingInVi, []);

      writeTempFile(tmp, 'en/only-en.md');
      writeTempFile(tmp, 'vi/only-vi.md');

      const mismatched = compareDocDirs(path.join(tmp, 'en'), path.join(tmp, 'vi'));
      assert.equal(mismatched.inSync, false);
      assert.deepEqual(mismatched.missingInEn, ['only-vi.md']);
      assert.deepEqual(mismatched.missingInVi, ['only-en.md']);
    });
  });

  it('compareDocDirs gracefully handles missing directories during migration', () => {
    withTempDir(tmp => {
      writeTempFile(tmp, 'en/intro.md');
      const res = compareDocDirs(path.join(tmp, 'en'), path.join(tmp, 'missing-vi'));
      assert.equal(res.enExists, true);
      assert.equal(res.viExists, false);
      assert.equal(res.inSync, false);
      assert.deepEqual(res.missingInVi, ['intro.md']);
    });
  });

  it('auditDocsSync compares docs/guides <-> docs/vi/guides and docs/api <-> docs/vi/api', () => {
    withTempDir(tmp => {
      writeTempFile(tmp, 'docs/guides/getting-started.md');
      writeTempFile(tmp, 'docs/vi/guides/getting-started.md');
      writeTempFile(tmp, 'docs/api/client.md');
      writeTempFile(tmp, 'docs/vi/api/client.md');

      const ok = auditDocsSync(tmp);
      assert.equal(ok.guides.inSync, true);
      assert.equal(ok.api.inSync, true);
      assert.equal(ok.allInSync, true);

      writeTempFile(tmp, 'docs/api/events.md');
      const drift = auditDocsSync(tmp);
      assert.equal(drift.guides.inSync, true);
      assert.equal(drift.api.inSync, false);
      assert.equal(drift.allInSync, false);
      assert.deepEqual(drift.api.missingInVi, ['events.md']);
    });
  });
});

describe('check-api-docs.js helpers', () => {
  it('collectMarkdownFiles scans nested .md files and ignores non-markdown files', () => {
    withTempDir(tmp => {
      writeTempFile(tmp, 'docs/api/index.md', '# API');
      writeTempFile(tmp, 'docs/api/nested/methods.md', '# Methods');
      writeTempFile(tmp, 'docs/api/ignore.txt', 'not markdown');
      writeTempFile(tmp, 'docs/vi/api/index.md', '# API VI');

      const enFiles = collectMarkdownFiles(path.join(tmp, 'docs/api'), tmp);
      const viFiles = collectMarkdownFiles(path.join(tmp, 'docs/vi/api'), tmp);

      assert.deepEqual(enFiles, ['docs/api/index.md', 'docs/api/nested/methods.md']);
      assert.deepEqual(viFiles, ['docs/vi/api/index.md']);
    });
  });

  it('collectDocFiles includes base files plus docs/api/**/*.md and docs/vi/api/**/*.md', () => {
    withTempDir(tmp => {
      writeTempFile(tmp, 'README.md', '# Root');
      writeTempFile(tmp, 'docs/api/overview.md', '# Overview');
      writeTempFile(tmp, 'docs/vi/api/overview.md', '# Tong quan');

      const docs = collectDocFiles(tmp);
      const paths = docs.map(d => d.path);
      assert.equal(paths.includes('README.md'), true);
      assert.equal(paths.includes('docs/api/overview.md'), true);
      assert.equal(paths.includes('docs/vi/api/overview.md'), true);
    });
  });

  it('runApiDocsAudit executes cleanly on the repository', () => {
    const result = runApiDocsAudit(rootDir);
    assert.ok(result.passed > 0);
    assert.ok(Array.isArray(result.warnings));
    assert.equal(result.scannedFiles.includes('README.md'), true);
  });
});
