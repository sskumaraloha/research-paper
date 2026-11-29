#!/usr/bin/env node
// Bundle scan (TEST_STRATEGY 4): fails if a production build contains test/mock
// markers, local URLs or forbidden code. Usage: node scripts/scan-bundle.mjs <distDir>
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: scan-bundle.mjs <distDir>');
  process.exit(2);
}

/** [label, pattern] - each must never appear in production output. */
const FORBIDDEN = [
  ['mock marker', /OCL_TEST_ONLY_7f3c/],
  ['TEST_ONLY marker', /TEST_ONLY/],
  ['mock control endpoint', /__control/],
  ['localhost URL', /localhost/i],
  ['loopback IP', /127\.0\.0\.1/],
  ['Vite dev client', /@vite\/client|vite\/dist\/client/],
  ['eval()', /\beval\s*\(/],
  ['new Function()', /new\s+Function\s*\(/],
  ['chrome.storage.sync (DATA_DESIGN 4.3)', /storage\.sync\b/],
  ['Kite order endpoint (A3)', /api\.kite\.trade\/orders|\/orders\/regular/],
  ['source map', /sourceMappingURL=/],
];

const files = [];
(function walk(d) {
  for (const name of readdirSync(d)) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p);
    else files.push(p);
  }
})(dir);

let problems = 0;
for (const file of files) {
  if (file.endsWith('.map')) {
    console.error(`FAIL ${relative(dir, file)}: source map file in production output`);
    problems++;
    continue;
  }
  if (!/\.(js|mjs|html|css|json)$/.test(file)) continue;
  const text = readFileSync(file, 'utf8');
  for (const [label, re] of FORBIDDEN) {
    if (re.test(text)) {
      console.error(`FAIL ${relative(dir, file)}: ${label}`);
      problems++;
    }
  }
}
if (files.length === 0) {
  console.error(`FAIL: ${dir} is empty`);
  process.exit(1);
}
if (problems > 0) {
  console.error(`bundle scan: ${problems} problem(s) in ${files.length} files`);
  process.exit(1);
}
console.log(`bundle scan: OK (${files.length} files, ${FORBIDDEN.length} rules)`);
