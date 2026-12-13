// npm run third-party: writes docs/third-party.md from the same lockfile check as `npm run licences` (B-032).
//
// The report lists every third-party package in package-lock.json with its licence and whether it ships to users
// (runtime) or only runs at build time (dev). It is generated, so rerun this script after any dependency change.
// With --check it writes nothing and exits 1 when docs/third-party.md is missing, out of date, or a package fails.
//
// Usage: node scripts/third-party.mjs [--check] [--lock path/to/package-lock.json] [--out path/to/third-party.md]

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkLockfile } from './licences.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

// The declared workspace packages (the root entry's "workspaces", copied from package.json) are this repo's own
// code under the MIT licence, so the inventory leaves them out. Any other path, such as a file: dependency, stays in.
function workspaceMatcher(lock) {
  const globs = lock.packages?.['']?.workspaces ?? [];
  const list = Array.isArray(globs) ? globs : globs.packages ?? [];
  const escape = (part) => part.replace(/[.+?^$()|[\]{}\\]/g, '\\$&');
  const res = list.map((g) => new RegExp('^' + g.replace(/\/+$/, '').split('*').map(escape).join('[^/]+') + '$'));
  return (row) => res.some((re) => re.test(row.path));
}

// npm run licences rejects a lockfile without a "packages" map, so the report does too.
export function assertSupported(lock) {
  if (!(lock.lockfileVersion >= 2) || !lock.packages || typeof lock.packages !== 'object')
    throw new Error('needs lockfile version 2 or 3 (a "packages" map); run npm install with npm 7 or later');
}

const cell = (s) => String(s).replace(/\|/g, '\\|');

// B-240: packages whose code ships inside the studio's own bundle (the design-system tokens are compiled into its
// CSS), so their licence notice travels with this report. Shown only while the package is in the lockfile.
const NOTICES = {
  '@coachsteff/designed-by-coachsteff': [
    'The studio takes its design tokens from Designed by CoachSteff (github:CoachSteff/designed-by-coachsteff, pinned',
    'to a release tag). Its code is MIT; the CoachSteff name, logos and the "Designed by CoachSteff" signature are',
    'reserved by its TRADEMARKS.md and are not covered by the licence.',
    '',
    '```text',
    'MIT License',
    '',
    'Copyright (c) 2026 Steff Vanhaverbeke',
    '',
    'Permission is hereby granted, free of charge, to any person obtaining a copy',
    'of this software and associated documentation files (the "Software"), to deal',
    'in the Software without restriction, including without limitation the rights',
    'to use, copy, modify, merge, publish, distribute, sublicense, and/or sell',
    'copies of the Software, and to permit persons to whom the Software is',
    'furnished to do so, subject to the following conditions:',
    '',
    'The above copyright notice and this permission notice shall be included in all',
    'copies or substantial portions of the Software.',
    '',
    'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR',
    'IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,',
    'FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE',
    'AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER',
    'LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,',
    'OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE',
    'SOFTWARE.',
    '```',
  ].join('\n'),
};

function notices(rows) {
  const shown = [...new Set(rows.map((r) => r.name))].filter((n) => NOTICES[n]).sort();
  return shown.flatMap((n) => ['', `### ${n}`, '', NOTICES[n]]);
}

function table(rows) {
  const lines = ['| Package | Version | Licence |', '| --- | --- | --- |'];
  for (const r of rows) lines.push(`| ${cell(r.name)} | ${cell(r.version)} | ${cell(r.licence)} |`);
  return lines.join('\n');
}

function counts(rows) {
  const by = new Map();
  for (const r of rows) by.set(r.licence, (by.get(r.licence) ?? 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([l, n]) => `${l} ${n}`).join(', ');
}

// One row per name and version: npm can install the same release at several paths.
export function thirdPartyRows(lock) {
  assertSupported(lock);
  const workspace = workspaceMatcher(lock);
  const seen = new Map();
  for (const r of checkLockfile(lock).filter((r) => !workspace(r))) {
    const key = `${r.name}@${r.version}`;
    const prev = seen.get(key);
    // A release that ships at runtime anywhere counts as runtime, and a failing copy is never hidden by a passing one.
    if (!prev) seen.set(key, r);
    else seen.set(key, { ...prev, scope: prev.scope === 'runtime' || r.scope === 'runtime' ? 'runtime' : 'dev', ok: prev.ok && r.ok });
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

// The verdict comes from every row npm run licences checks, workspace packages included, so the two always agree.
export function failing(lock) {
  assertSupported(lock);
  return checkLockfile(lock).filter((r) => !r.ok);
}

export function render(lock) {
  const rows = thirdPartyRows(lock);
  const runtime = rows.filter((r) => r.scope === 'runtime');
  const dev = rows.filter((r) => r.scope === 'dev');
  const bad = failing(lock);
  return [
    '# Third-party licences',
    '',
    'Generated by `npm run third-party` (scripts/third-party.mjs) from package-lock.json. Do not edit by hand:',
    'rerun the script after any dependency change. The licence rule is in [CONTRIBUTING.md](../CONTRIBUTING.md) and',
    '`npm run licences` checks it.',
    '',
    'Creamymusic itself is MIT-licensed; see [LICENSE](../LICENSE).',
    '',
    '## Audit',
    '',
    `- Result: ${bad.length ? `**FAIL**, ${bad.length} package(s) break the rule` : 'pass, every package follows the rule'}.`,
    `- Runtime (ships to users; MIT, ISC, BSD, Apache-2.0 or OFL allowed): ${runtime.length} packages. ${counts(runtime)}.`,
    `- Build time only (MPL-2.0, CC-BY-4.0 and BlueOak-1.0.0 also allowed): ${dev.length} packages. ${counts(dev)}.`,
    '- GPL, AGPL and LGPL are not allowed anywhere.',
    ...(bad.length ? ['', '### Failing', '', table(bad)] : []),
    '',
    '## Runtime dependencies',
    '',
    table(runtime),
    '',
    '## Build-time dependencies',
    '',
    table(dev),
    ...(notices(rows).length ? ['', '## Notices', ...notices(rows)] : []),
    '',
  ].join('\n');
}

function arg(argv, name, fallback) {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}

function main(argv) {
  const lockPath = arg(argv, '--lock', `${root}package-lock.json`);
  const outPath = arg(argv, '--out', `${root}docs/third-party.md`);
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  try {
    assertSupported(lock);
  } catch (e) {
    console.error(`${lockPath}: ${e.message}`);
    return 1;
  }
  const text = render(lock);
  const bad = failing(lock).length;
  if (argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(outPath, 'utf8');
    } catch {
      // Missing counts as out of date.
    }
    if (current !== text) {
      console.error(`${outPath} is out of date: run npm run third-party`);
      return 1;
    }
  } else {
    writeFileSync(outPath, text);
    console.error(`wrote ${outPath}`);
  }
  if (bad) console.error(`${bad} package(s) break the licence rule; run npm run licences for details`);
  return bad ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
