import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function getFiles(dir, baseDir = dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  const results = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...getFiles(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

export function compareDocDirs(enDir, viDir) {
  const enExists = fs.existsSync(enDir);
  const viExists = fs.existsSync(viDir);
  const enFiles = getFiles(enDir);
  const viFiles = getFiles(viDir);
  const missingInEn = viFiles.filter(f => !enFiles.includes(f));
  const missingInVi = enFiles.filter(f => !viFiles.includes(f));
  const inSync = enExists && viExists && missingInEn.length === 0 && missingInVi.length === 0;

  return { enExists, viExists, enFiles, viFiles, missingInEn, missingInVi, inSync };
}

export function auditDocsSync(rootDir = path.resolve(__dirname, '..')) {
  const guides = compareDocDirs(
    path.join(rootDir, 'docs', 'guides'),
    path.join(rootDir, 'docs', 'vi', 'guides'),
  );
  const api = compareDocDirs(
    path.join(rootDir, 'docs', 'api'),
    path.join(rootDir, 'docs', 'vi', 'api'),
  );

  return {
    guides,
    api,
    allInSync: guides.inSync && api.inSync,
  };
}

function printSectionReport(label, result) {
  console.log(`\n=== ${label} ===`);
  if (!result.enExists || !result.viExists) {
    console.log(
      `Migration pending or missing directory (EN exists: ${result.enExists}, VI exists: ${result.viExists}).`,
    );
  }
  console.log(`EN files (${result.enFiles.length}):`);
  if (result.enFiles.length > 0) console.log(result.enFiles.join('\n'));

  console.log(`\nVI files (${result.viFiles.length}):`);
  if (result.viFiles.length > 0) console.log(result.viFiles.join('\n'));

  console.log('\nMissing in EN:', result.missingInEn.length === 0 ? 'None (100% matched!)' : result.missingInEn);
  console.log('Missing in VI:', result.missingInVi.length === 0 ? 'None (100% matched!)' : result.missingInVi);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isMain) {
  const report = auditDocsSync();
  printSectionReport('Guides (docs/guides <-> docs/vi/guides)', report.guides);
  printSectionReport('API (docs/api <-> docs/vi/api)', report.api);

  if (report.allInSync) {
    console.log('\n>>> All guide & API documentation files are in 1:1 sync between EN and VI! <<<');
  }
}
