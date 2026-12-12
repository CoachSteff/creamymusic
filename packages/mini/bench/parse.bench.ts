// npm run bench: parse time of a generated 2,000-character mini-notation file, p50 and p95 over many runs.
// Fails (exit 1) when p95 is 15 ms or more. Needs Node 22.18 or later (built-in type stripping).

import { parseMini } from '../src/index.ts';
import { generateSource } from './generate.ts';

// The repo has no @types/node; this is the one piece of `process` the script needs.
const proc = (globalThis as unknown as { process: { version: string; exitCode?: number } }).process;

const TARGET_LENGTH = 2000;
const RUNS = 500;
const WARMUP = 50;
const P95_LIMIT_MS = 15;

const source = generateSource(TARGET_LENGTH);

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
