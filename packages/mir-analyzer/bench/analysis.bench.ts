// npm run bench:analysis: wall time of render() (B-051) plus analyseTree and analyseBuffer for 4 cycles of a
// mixed pattern, p50 and p95 over 20 runs. Fails (exit 1) when p95 is 200 ms or more, the closed-loop budget.
// Needs Node 22.18 or later (built-in type stripping).

import { render } from '@creamymusic/audio-engine';
import { parseDocument } from '@creamymusic/mini';
import { analyseBuffer, analyseTree } from '../src/index.ts';

// The repo has no @types/node in this package; this is the one piece of `process` the script needs.
const proc = (globalThis as unknown as { process: { version: string; exitCode?: number } }).process;

const CYCLES = 4;
const RUNS = 20;
const WARMUP = 3;
const P95_LIMIT_MS = 200;
const SOURCE = '[bd(3,8), hh*8, ~ sd, <c3 e3 g3 [a3 c4]>*2, <[c5 e5] g5 b4 d5>]';

const doc = parseDocument(SOURCE);
const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

async function once() {
  const t0 = performance.now();
  const out = await render(doc, { cycles: CYCLES });
  const t1 = performance.now();
  const tree = analyseTree(doc, { cycles: CYCLES });
  const t2 = performance.now();
  const audio = analyseBuffer(out.channels, out.sampleRate);
  const t3 = performance.now();
  return { render: t1 - t0, tree: t2 - t1, buffer: t3 - t2, total: t3 - t0, treeResult: tree, audioResult: audio };
}

for (let i = 0; i < WARMUP; i++) await once();
const runs: Awaited<ReturnType<typeof once>>[] = [];
for (let i = 0; i < RUNS; i++) runs.push(await once());

const stats = (key: 'render' | 'tree' | 'buffer' | 'total') => {
  const s = runs.map((x) => x[key]).sort((a, b) => a - b);
  return { p50: percentile(s, 50), p95: percentile(s, 95) };
};
const fmt = (ms: number) => `${ms.toFixed(2)} ms`;
const last = runs[runs.length - 1];
console.log(`analysis bench: ${CYCLES} cycles of "${SOURCE}", ${RUNS} runs after ${WARMUP} warm-up, Node ${proc.version}`);
for (const key of ['render', 'tree', 'buffer'] as const) {
  const { p50, p95 } = stats(key);
  console.log(`  ${key.padEnd(7)} p50 ${fmt(p50)}  p95 ${fmt(p95)}`);
}
const total = stats('total');
console.log(`  total   p50 ${fmt(total.p50)}  p95 ${fmt(total.p95)}  (limit p95 < ${P95_LIMIT_MS} ms)`);
console.log(`  result: ${last.treeResult.key?.name ?? 'no key'}, ${last.treeResult.density} events/cycle, ` +
  `rms ${last.audioResult.rmsDb.toFixed(1)} dBFS, centroid ${last.audioResult.spectralCentroid.toFixed(0)} Hz`);
if (total.p95 >= P95_LIMIT_MS) {
  console.error(`FAIL: p95 ${fmt(total.p95)} is ${P95_LIMIT_MS} ms or more`);
  proc.exitCode = 1;
} else console.log('ok');
