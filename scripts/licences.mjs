// npm run licences: checks every package in package-lock.json against the licence rule in CONTRIBUTING.md.
//
// Output (stdout): one tab-separated line per package: name, version, licence, scope (runtime|dev), verdict (ok|FAIL).
// With --json the same rows are printed as a JSON array. The summary goes to stderr. Exit code 1 if any row fails.
//
// Usage: node scripts/licences.mjs [path/to/package-lock.json] [--json]

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RUNTIME = [/^MIT$/, /^ISC$/, /^0BSD$/, /^BSD-[\w.-]+$/, /^Apache-2\.0$/, /^OFL-[\w.-]+$/];
const DEV_ONLY = [/^MPL-2\.0$/, /^CC-BY-4\.0$/, /^BlueOak-1\.0\.0$/];
const BANNED = /GPL/i; // GPL, AGPL and LGPL in every version and variant

// Parses an SPDX expression into a tree of {op: 'OR'|'AND', left, right} and {id} nodes.
// AND binds tighter than OR; parentheses group; "X WITH exception" and a trailing "+" reduce to X.
export function parseSpdx(expr) {
  const tokens = expr.match(/\(|\)|[^\s()]+/g) ?? [];
  let i = 0;
  const peek = () => tokens[i];
  const next = () => tokens[i++];
  function primary() {
    const t = next();
    if (t === undefined) throw new Error(`unexpected end of licence expression: ${expr}`);
    if (t === '(') {
      const node = or();
      if (next() !== ')') throw new Error(`missing ) in licence expression: ${expr}`);
      return node;
    }
    if (t === ')' || /^(AND|OR|WITH)$/i.test(t)) throw new Error(`unexpected ${t} in licence expression: ${expr}`);
    if (peek()?.toUpperCase() === 'WITH') { next(); next(); }
    return { id: t.replace(/\+$/, '') };
  }
  function and() {
    let node = primary();
    while (peek()?.toUpperCase() === 'AND') { next(); node = { op: 'AND', left: node, right: primary() }; }
    return node;
  }
  function or() {
    let node = and();
    while (peek()?.toUpperCase() === 'OR') { next(); node = { op: 'OR', left: node, right: and() }; }
    return node;
  }
  const tree = or();
  if (i < tokens.length) throw new Error(`unexpected ${tokens[i]} in licence expression: ${expr}`);
  return tree;
}

function idAllowed(id, scope) {
  if (BANNED.test(id)) return false;
  if (RUNTIME.some((re) => re.test(id))) return true;
  return scope === 'dev' && DEV_ONLY.some((re) => re.test(id));
}

// OR: one acceptable choice is enough. AND: every part must be acceptable.
function treeAllowed(node, scope) {
  if (node.id) return idAllowed(node.id, scope);
  const l = treeAllowed(node.left, scope);
  const r = treeAllowed(node.right, scope);
  return node.op === 'OR' ? l || r : l && r;
}

export function licenceAllowed(licence, scope) {
  if (typeof licence !== 'string' || !licence.trim()) return false;
  try {
    return treeAllowed(parseSpdx(licence), scope);
  } catch {
    return false;
  }
}

// Scope comes from the lockfile flags. `dev` means only the dev tree reaches the package. `devOptional` means it is
// also an optional dependency of a runtime package, so it can ship to users and is checked as runtime.
export function scopeOf(entry) {
  return entry.dev === true ? 'dev' : 'runtime';
}

export function checkLockfile(lock) {
  const rows = [];
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path === '' || entry.link) continue; // the root project, and workspace symlinks whose target has its own entry
    const name = entry.name ?? path.split('node_modules/').pop();
    const licence = typeof entry.license === 'string' && entry.license.trim() ? entry.license : 'UNKNOWN';
    const scope = scopeOf(entry);
    rows.push({ name, version: entry.version ?? '', licence, scope, ok: licenceAllowed(entry.license, scope), path });
  }
  return rows;
}

function main(argv) {
  const json = argv.includes('--json');
  const file = argv.find((a) => !a.startsWith('--')) ?? 'package-lock.json';
  const lock = JSON.parse(readFileSync(file, 'utf8'));
  if (lock.lockfileVersion < 2 || !lock.packages) {
    console.error(`${file}: needs lockfile version 2 or 3 (a "packages" map)`);
    return 1;
  }
  const rows = checkLockfile(lock);
  if (json) console.log(JSON.stringify(rows, null, 2));
  else for (const r of rows) console.log([r.name, r.version, r.licence, r.scope, r.ok ? 'ok' : 'FAIL'].join('\t'));
  const bad = rows.filter((r) => !r.ok);
  for (const r of bad) console.error(`FAIL ${r.name}@${r.version}: ${r.licence} is not allowed as a ${r.scope} dependency`);
  console.error(`${rows.length} packages, ${bad.length} failing (rule: CONTRIBUTING.md)`);
  return bad.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
