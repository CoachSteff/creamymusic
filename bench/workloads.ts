// The four PRD section 6 workloads, written once and run unchanged in Node (bench/run.mjs imports this file) and in
// headless Chromium (run.mjs bundles it with esbuild). Each returns its raw timings in milliseconds; run.mjs turns
// them into p50/p95 and judges them against the targets.

import { parseMini } from '@creamymusic/mini';
import { generateLines } from '../packages/mini/bench/generate.ts';
import { analysisOnce, CYCLES, SOURCE as ANALYSIS_SOURCE } from '../packages/mir-analyzer/bench/analysis.ts';
import { Scheduler } from '../packages/ui-studio/src/transport/scheduler.ts';

export type Workload = { name: string; target: number; detail: string; samples: number[] };

export const DOCUMENT_LINES = 200;
export const TICKS = 100;
/** Six layers, about 140 events per cycle, played at 2 cps: the studio's heaviest realistic load. */
export const DENSE = '[bd*16, hh*32, sd(5,8)*4, <c3 e3 g3 b3>*16, [c5 e5 g5]*16, <[a4 c5] [b4 d5]>*8]';
export const DENSE_CPS = 2;
const TICK_S = 0.025; // the studio scheduler's interval
const WARMUP = 5;

const time = (fn: () => void) => {
  const t0 = performance.now();
  fn();
  return performance.now() - t0;
};

function repeat(runs: number, fn: () => void) {
  for (let i = 0; i < WARMUP; i++) fn();
  return Array.from({ length: runs }, () => time(fn));
}

/** One sample per tick: `runs` fresh schedulers, each polled `TICKS` times on a clock advanced 25 ms per tick. */
function schedulerTicks(runs: number) {
  const pattern = parseMini(DENSE);
  const samples: number[] = [];
  let events = 0;
  for (let run = 0; run < runs + 1; run++) {
    let clock = 0;
    const scheduler = new Scheduler({ now: () => clock, send: (e) => { events += e.length; }, cps: DENSE_CPS });
    scheduler.play(pattern); // plays from a timer; stop it at once and drive poll() by hand instead
    scheduler.stop();
    for (let i = 0; i < TICKS; i++) {
      clock += TICK_S;
      const ms = time(() => scheduler.poll());
      if (run > 0) samples.push(ms); // run 0 is the warm-up
    }
  }
  return { samples, eventsPerTick: events / ((runs + 1) * TICKS) };
}

/** `corpus` is every `src` of packages/mini/test/behaviour (B-053); the caller reads it, so this file needs no fs. */
export async function runAll(opts: { corpus: string[]; runs: number; workletUrl?: string }): Promise<Workload[]> {
  const { corpus, runs } = opts;
  const out: Workload[] = [];

  out.push({
    name: 'parse.corpus', target: 15, detail: `all ${corpus.length} B-053 cases parsed once per run, ${runs} runs`,
    samples: repeat(runs, () => { for (const src of corpus) parseMini(src); }),
  });

  const doc = generateLines(DOCUMENT_LINES);
  out.push({
    name: 'parse.document', target: 15, detail: `${DOCUMENT_LINES} lines, ${doc.length} characters, ${runs} runs`,
    samples: repeat(runs, () => { parseMini(doc); }),
  });

  const ticks = schedulerTicks(runs);
  out.push({
    name: 'scheduler.tick', target: 5,
    detail: `${runs} runs of ${TICKS} ticks (25 ms each) of "${DENSE}" at ${DENSE_CPS} cps, ${ticks.eventsPerTick.toFixed(1)} events per tick`,
    samples: ticks.samples,
  });

  for (let i = 0; i < 3; i++) await analysisOnce(opts.workletUrl);
  const totals: number[] = [];
  for (let i = 0; i < runs; i++) totals.push((await analysisOnce(opts.workletUrl)).total);
  out.push({
    name: 'render+analysis', target: 200, detail: `render() + analyseTree + analyseBuffer, ${CYCLES} cycles of "${ANALYSIS_SOURCE}", ${runs} runs`,
    samples: totals,
  });
  return out;
}
