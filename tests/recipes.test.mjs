import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const recipesDir = path.join(rootDir, 'docs', 'recipes');
const platformsJsonPath = path.join(recipesDir, 'platforms.json');

const platformsData = JSON.parse(fs.readFileSync(platformsJsonPath, 'utf8'));

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else {
      results.push(fullPath);
    }
  }
  return results;
}

test('all platforms in platforms.json have embed.html, vanilla.js, sdk.js and no wrapper.js', () => {
  assert.ok(Array.isArray(platformsData.platforms), 'platforms should be an array');
  assert.ok(platformsData.platforms.length >= 18, `expected at least 18 platforms, got ${platformsData.platforms.length}`);

  for (const platform of platformsData.platforms) {
    const dir = path.join(recipesDir, platform.id);
    assert.ok(fs.existsSync(dir), `Missing directory for platform ${platform.id}`);
    assert.ok(fs.existsSync(path.join(dir, 'embed.html')), `Missing embed.html for ${platform.id}`);
    assert.ok(fs.existsSync(path.join(dir, 'vanilla.js')), `Missing vanilla.js for ${platform.id}`);
    assert.ok(fs.existsSync(path.join(dir, 'sdk.js')), `Missing sdk.js for ${platform.id}`);
    assert.equal(fs.existsSync(path.join(dir, 'wrapper.js')), false, `Legacy wrapper.js still exists for ${platform.id}`);
  }
});

test('no wrapper.js or adapters.set( remains anywhere in docs/recipes/', () => {
  const allFiles = walkFiles(recipesDir);
  for (const filePath of allFiles) {
    assert.notEqual(path.basename(filePath), 'wrapper.js', `Found leftover wrapper.js at ${filePath}`);
    const content = fs.readFileSync(filePath, 'utf8');
    assert.equal(
      content.includes('adapters.set('),
      false,
      `Found legacy adapters.set( in ${path.relative(rootDir, filePath)}`,
    );
  }
});

test('platforms.json noteVi and noteEn contain plain text without raw HTML tags', () => {
  const htmlTagPattern = /<[^>]+>/;
  for (const platform of platformsData.platforms) {
    assert.equal(
      htmlTagPattern.test(platform.noteVi || ''),
      false,
      `noteVi for ${platform.id} contains raw HTML tags: ${platform.noteVi}`,
    );
    assert.equal(
      htmlTagPattern.test(platform.noteEn || ''),
      false,
      `noteEn for ${platform.id} contains raw HTML tags: ${platform.noteEn}`,
    );
  }
});

test('VitePress playground component and pages exist', () => {
  assert.ok(
    fs.existsSync(path.join(rootDir, 'docs', '.vitepress', 'components', 'RecipesPlayground.vue')),
    'Missing RecipesPlayground.vue',
  );
  assert.ok(fs.existsSync(path.join(rootDir, 'docs', 'playground.md')), 'Missing docs/playground.md');
  assert.ok(fs.existsSync(path.join(rootDir, 'docs', 'vi', 'playground.md')), 'Missing docs/vi/playground.md');
});
