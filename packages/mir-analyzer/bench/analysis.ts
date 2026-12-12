// The B-025 closed-loop workload: render() (B-051) plus analyseTree and analyseBuffer for 4 cycles of a mixed pattern.
// Shared by analysis.bench.ts (Node) and the root harness, bench/workloads.ts (Node and headless Chromium).

import { render } from '@creamymusic/audio-engine';
import { parseDocument } from '@creamymusic/mini';
import { analyseBuffer, analyseTree } from '../src/index.ts';

export const CYCLES = 4;
export const SOURCE = '[bd(3,8), hh*8, ~ sd, <c3 e3 g3 [a3 c4]>*2, <[c5 e5] g5 b4 d5>]';

const doc = parseDocument(SOURCE);

/** One timed pass. In the browser pass `workletUrl` (the bundled audio-engine worklet) so render() uses it. */
export async function analysisOnce(workletUrl?: string) {
  const t0 = performance.now();
  const out = await render(doc, { cycles: CYCLES, workletUrl });
  const t1 = performance.now();
  const tree = analyseTree(doc, { cycles: CYCLES });
  const t2 = performance.now();
  const audio = analyseBuffer(out.channels, out.sampleRate);
  const t3 = performance.now();
  return { render: t1 - t0, tree: t2 - t1, buffer: t3 - t2, total: t3 - t0, treeResult: tree, audioResult: audio };
}
