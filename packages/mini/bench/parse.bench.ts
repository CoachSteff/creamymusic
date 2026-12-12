// npm run bench: parse time of a generated 2,000-character mini-notation file, p50 and p95 over many runs.
// Fails (exit 1) when p95 is 15 ms or more. Needs Node 22.18 or later (built-in type stripping).

import { parseMini } from '../src/index.ts';

// The repo has no @types/node; this is the one piece of `process` the script needs.
const proc = (globalThis as unknown as { process: { version: string; exitCode?: number } }).process;

const TARGET_LENGTH = 2000;
const RUNS = 500;
const WARMUP = 50;
const P95_LIMIT_MS = 15;

// A deterministic generator (no Math.random), so every run measures the same text.
let state = 12345;
const next = (n: number) => {
  state = (Math.imul(state, 1103515245) + 12345) >>> 0;
  return state % n;
};
const NAMES = ['bd', 'sn', 'hh', 'oh', 'cp', 'c3', 'e3', 'g#3', 'bd:3', '0', '2', '-1', '~'];
const MODS = ['', '', '', '*2', '/2', '(3,8)', '(5,8,2)', '@3', '!2', '!', '?', '?0.3'];

function term(depth: number): string {
  const k = next(10);
  if (depth < 3 && k === 0) return `[${seq(depth + 1, 2 + next(3))}]`;
  if (depth < 3 && k === 1) return `<${seq(depth + 1, 2 + next(3))}>`;
  if (depth < 3 && k === 2) return `[${seq(depth + 1, 2)}, ${seq(depth + 1, 3)}]`;
  return NAMES[next(NAMES.length)];
}
function seq(depth: number, n: number): string {
  return Array.from({ length: n }, () => {
    const t = term(depth);
    const m = MODS[next(MODS.length)];
    return depth > 0 && m.startsWith('@') ? t : t + m; // "@" inside <> is a syntax error, so keep it at top level
  }).join(' ');
}

let source = '';
while (source.length < TARGET_LENGTH) source += `${source ? ' .\n' : ''}${seq(0, 6)}`;
source = source.slice(0, source.lastIndexOf('\n', TARGET_LENGTH)).trimEnd();
if (source.endsWith('.')) source = source.slice(0, -1).trimEnd();
while (source.length < TARGET_LENGTH) source += TARGET_LENGTH - source.length >= 2 ? ' ~' : ' ';

parseMini(source); // fail fast if the generated text does not parse
for (let i = 0; i < WARMUP; i++) parseMini(source);
const times: number[] = [];
for (let i = 0; i < RUNS; i++) {
  const t0 = performance.now();
  parseMini(source);
  times.push(performance.now() - t0);
}
times.sort((a, b) => a - b);
const pct = (p: number) => times[Math.min(times.length - 1, Math.ceil((p / 100) * times.length) - 1)];
const p50 = pct(50);
const p95 = pct(95);

console.log(`mini parse, ${source.length} characters, ${RUNS} runs (node ${proc.version})`);
console.log(`p50 ${p50.toFixed(3)} ms`);
console.log(`p95 ${p95.toFixed(3)} ms (limit ${P95_LIMIT_MS} ms)`);
if (p95 >= P95_LIMIT_MS) {
  console.error('p95 is over the limit');
  proc.exitCode = 1;
}
