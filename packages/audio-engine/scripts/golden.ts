// Regenerates the golden references in test/golden/ from test/cases.ts.
// Run: npm run golden -w @creamymusic/audio-engine (Node 22.18+ runs this TypeScript directly).

import { writeFileSync } from 'node:fs';
import { CASES, DURATION, SAMPLE_RATE, SEED, testSample } from '../test/cases.ts';
import { renderOffline } from '../src/engine.ts';
import { encodeWav } from '../src/wav.ts';

for (const [name, events] of Object.entries(CASES)) {
  const out = renderOffline(events, { sampleRate: SAMPLE_RATE, duration: DURATION, seed: SEED, samples: testSample() });
  const peak = Math.max(...out.map((ch) => ch.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  if (peak >= 1) throw new Error(`${name} peaks at ${peak.toFixed(3)}; 16-bit WAV would clip, so lower its gain`);
  const file = new URL(`../test/golden/${name}.wav`, import.meta.url);
  writeFileSync(file, encodeWav(out, SAMPLE_RATE));
  console.log(`wrote test/golden/${name}.wav`);
}
