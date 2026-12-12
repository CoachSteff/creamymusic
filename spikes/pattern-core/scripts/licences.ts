// npm run licences: lists every package in the lockfile by licence and fails on anything not permissive.

import { readFileSync } from 'node:fs';

const ALLOWED = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0']);
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, { version?: string; license?: string }> };
const byLicence = new Map<string, string[]>();
for (const [path, pkg] of Object.entries(lock.packages)) {
  if (!path) continue;
  const name = `${path.split('node_modules/').pop()}@${pkg.version}`;
  const lic = pkg.license ?? 'UNKNOWN';
  byLicence.set(lic, [...(byLicence.get(lic) ?? []), name]);
}
let bad = 0;
for (const [lic, names] of byLicence) {
  const ok = ALLOWED.has(lic);
  if (!ok) bad += names.length;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${lic.padEnd(13)} ${String(names.length).padStart(3)}  ${names.join(', ')}`);
}
console.log(bad ? `${bad} package(s) with a licence outside the allow-list` : 'all packages are MIT, ISC, BSD or Apache-2.0');
process.exit(bad ? 1 : 0);
