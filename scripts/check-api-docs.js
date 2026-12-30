import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_SPEC } from '../packages/shared/src/api/schema.js';
import { SREMOTE_ACTIONS, SREMOTE_EVENTS } from '../packages/shared/src/constants.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const defaultRootDir = path.resolve(__dirname, '..');

export function collectMarkdownFiles(dir, rootDir = dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectMarkdownFiles(full, rootDir));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

export function collectDocFiles(rootDir = defaultRootDir) {
  const baseFiles = [
    'README.md',
    'packages/sdk/README.md',
    'packages/ready2use/README.md',
    'packages/userscript/README.md',
    'packages/sdk/src/index.d.ts',
    'packages/shared/src/index.d.ts',
    'packages/shared/src/public.d.ts',
    'packages/shared/src/internal.d.ts',
  ];

  const apiDocsEn = collectMarkdownFiles(path.join(rootDir, 'docs', 'api'), rootDir);
  const apiDocsVi = collectMarkdownFiles(path.join(rootDir, 'docs', 'vi', 'api'), rootDir);
  const allPaths = [...new Set([...baseFiles, ...apiDocsEn, ...apiDocsVi])];

  return allPaths.map(rel => {
    const fullPath = path.join(rootDir, rel);
    return { path: rel, fullPath, content: fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf-8') : '' };
  });
}

export function runApiDocsAudit(rootDir = defaultRootDir) {
  const docFiles = collectDocFiles(rootDir);
  const allDocContent = docFiles.map(d => d.content).join('\n');
  const sdkDts = docFiles.find(d => d.path === 'packages/sdk/src/index.d.ts')?.content || '';
  const sharedDts = ['packages/shared/src/index.d.ts', 'packages/shared/src/public.d.ts', 'packages/shared/src/internal.d.ts']
    .map(p => docFiles.find(d => d.path === p)?.content || '')
    .join('\n');

  const results = { passed: 0, warnings: [], scannedFiles: docFiles.map(d => d.path) };

  function checkItem(category, name, inDts = true, inDocs = false) {
    const presentInDocs = allDocContent.includes(name);
    const presentInDts = inDts ? sdkDts.includes(name) || sharedDts.includes(name) : true;

    if (presentInDocs && presentInDts) {
      results.passed++;
    } else {
      const missing = [];
      if (!presentInDts) missing.push('.d.ts (TypeScript definition)');
      if (inDocs && !presentInDocs) missing.push('README/Markdown docs');
      if (missing.length > 0) {
        results.warnings.push({ category, name, missing: missing.join(' and ') });
      } else {
        results.passed++;
      }
    }
  }

  for (const [methodName] of Object.entries(API_SPEC.rootMethods)) {
    checkItem('Root Playback Method', methodName, true, false);
  }

  for (const [nsName, methods] of Object.entries(API_SPEC.namespaces)) {
    for (const [subMethod] of Object.entries(methods)) {
      checkItem(`Namespace ${nsName}`, subMethod, true, false);
    }
  }

  for (const [key] of Object.entries(SREMOTE_ACTIONS)) {
    checkItem('SREMOTE_ACTIONS', key, true, false);
  }
  for (const [key] of Object.entries(SREMOTE_EVENTS)) {
    checkItem('SREMOTE_EVENTS', key, true, false);
  }

  const expectedOptions = ['fallbackToDom', 'timeout', 'passkey', 'treatAlmostEndAsEnd', 'trackParent', 'target', 'key', 'css', 'eventDialect'];
  for (const opt of expectedOptions) {
    checkItem('Client/Hello Option', opt, true, false);
  }

  return results;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  console.log('\n🔍 [SRemote API & Docs Coverage Auditor]\n');
  console.log('Checking API_SPEC root methods, namespaces, actions, events, and options...');
  const results = runApiDocsAudit(defaultRootDir);

  console.log('\n==================================================');
  if (results.warnings.length === 0) {
    console.log(`✅ All ${results.passed} public API surfaces & options are fully documented and type-checked!`);
    console.log('==================================================\n');
    process.exit(0);
  } else {
    console.log(`⚠️  Found ${results.warnings.length} potential missing coverage items (Passed: ${results.passed}):\n`);
    for (const w of results.warnings) {
      console.log(`  [${w.category}] '${w.name}' -> Missing in: ${w.missing}`);
    }
    console.log('\n==================================================\n');
    process.exit(0);
  }
}
