import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SCAN_DIRS = ['packages', 'tests', 'scripts'];
const PUBLIC_ALLOWLIST = new Set(['isActionResult']);

function walk(dir, files = []) {
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else if (/\.(js|mjs|ts)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) files.push(full);
  }
  return files;
}

const allFiles = SCAN_DIRS.flatMap(d => walk(path.join(ROOT, d)));
const fileContents = new Map(allFiles.map(f => [f, fs.readFileSync(f, 'utf8')]));

const targetFiles = allFiles.filter(f => {
  const rel = path.relative(ROOT, f).replace(/\\/g, '/');
  return rel.startsWith('packages/shared/src/') || rel.startsWith('packages/sdk/src/') || rel.startsWith('packages/userscript/src/') || rel.startsWith('packages/ready2use/src/');
});

const BARREL_FILES = new Set([
  'packages/shared/src/index.js',
  'packages/shared/src/public.js',
  'packages/shared/src/internal.js',
  'packages/shared/src/dom.js',
  'packages/sdk/src/index.js',
  'packages/sdk/src/drivers/index.js',
  'packages/sdk/src/fluent/index.js',
]);

const exportDefs = [];
for (const file of targetFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  if (BARREL_FILES.has(rel)) continue;
  if (rel.startsWith('packages/ready2use/src/providers/')) continue;
  const text = fileContents.get(file);

  for (const m of text.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z0-9_$]+)/gm)) {
    exportDefs.push({ name: m[1], file: rel });
  }
  for (const m of text.matchAll(/^export\s*\{([^}]+)\}(?!\s*from)/gm)) {
    for (const part of m[1].split(',')) {
      const clean = part.trim();
      if (!clean) continue;
      const asMatch = clean.match(/^([A-Za-z0-9_$]+)\s+as\s+([A-Za-z0-9_$]+)$/);
      exportDefs.push({ name: asMatch ? asMatch[2] : clean, file: rel });
    }
  }
}

const unusedExports = [];
for (const def of exportDefs) {
  if (PUBLIC_ALLOWLIST.has(def.name)) continue;
  const re = new RegExp(`\\b${def.name}\\b`);
  let refFiles = 0;
  for (const [f, text] of fileContents.entries()) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    if (rel === def.file || BARREL_FILES.has(rel)) continue;
    if (re.test(text)) refFiles++;
  }
  if (refFiles === 0) {
    unusedExports.push(def);
  }
}

const namespaces = {
  dom: ['resolve', 'findAll', 'watch', 'isValid', 'hasSource', 'getFullscreenElement', 'isElementFullscreen', 'requestFullscreen', 'exitFullscreen'],
  events: ['bind'],
  actions: ['run', 'can', 'resolve', 'validate', 'wrapAdapter'],
  instance: ['createManager', 'generateId'],
  packet: ['parse', 'cmd', 'ack', 'control', 'event'],
};

const unusedNsProps = [];
for (const [ns, props] of Object.entries(namespaces)) {
  for (const prop of props) {
    const re = new RegExp(`\\b${ns}\\.${prop}\\b`, 'g');
    let total = 0;
    for (const [f, text] of fileContents.entries()) {
      const rel = path.relative(ROOT, f).replace(/\\/g, '/');
      if (rel.startsWith('packages/shared/src/') && text.includes(`const ${ns} =`)) continue;
      const matches = text.match(re);
      if (matches) total += matches.length;
    }
    if (total === 0) unusedNsProps.push(`${ns}.${prop}`);
  }
}

const unusedPrivateFns = [];
for (const file of targetFiles) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const text = fileContents.get(file);
  for (const m of text.matchAll(/^(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/gm)) {
    const fnName = m[1];
    const matches = text.match(new RegExp(`\\b${fnName}\\b`, 'g'));
    if (!matches || matches.length <= 1) {
      unusedPrivateFns.push({ name: fnName, file: rel });
    }
  }
}

if (unusedExports.length > 0 || unusedNsProps.length > 0 || unusedPrivateFns.length > 0) {
  if (unusedExports.length > 0) {
    console.error('Unused exports found:');
    for (const u of unusedExports) console.error(`  - ${u.name} (${u.file})`);
  }
  if (unusedNsProps.length > 0) {
    console.error('Unused namespace properties found:');
    for (const p of unusedNsProps) console.error(`  - ${p}`);
  }
  if (unusedPrivateFns.length > 0) {
    console.error('Unused private top-level functions found:');
    for (const fn of unusedPrivateFns) console.error(`  - ${fn.name} (${fn.file})`);
  }
  process.exit(1);
}

console.log('Dead-code & namespace export audit passed (0 unused exports, 0 unused namespace properties, 0 unused private functions).');
