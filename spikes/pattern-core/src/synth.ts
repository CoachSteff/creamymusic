// A tiny offline synth: sine voices for note names and numbers, a noise burst for drum-like names.
// Floats appear only here, after the exact event times have been converted to sample positions.

import { onsets, query } from './query.ts';
import { r } from './rational.ts';
import type { PatternNode, Value } from './tree.ts';

const NOTE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NOISY = new Set(['hh', 'sd', 'cp', 'noise', 'oh']);

/** "c4", "eb3", "f#5" or a MIDI number to Hz (A4 = 440 Hz, 12-tone equal temperament). */
export function frequency(value: Value): number | undefined {
  if (typeof value === 'number') return 440 * 2 ** ((value - 69) / 12);
  const m = /^([a-g])(#|b)?(-?\d)?$/i.exec(value);
  if (!m) return value === 'bd' ? 55 : undefined;
  const midi = 12 * (Number(m[3] ?? 3) + 1) + NOTE[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

export function render(tree: PatternNode, cycles: number, cps: number, sampleRate = 44100): Float32Array {
  const seconds = cycles / cps;
  const out = new Float32Array(Math.round(seconds * sampleRate));
  let seed = 1;
  const noise = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 31) - 1; // LCG, deterministic

  for (const e of onsets(query(tree, r(0), r(cycles)))) {
    const start = Math.round((e.whole.begin.toNumber() / cps) * sampleRate);
    const length = Math.round((e.whole.end.sub(e.whole.begin).toNumber() / cps) * sampleRate);
    const hz = frequency(e.value);
    const noisy = NOISY.has(String(e.value));
    if (hz === undefined && !noisy) continue;
    const decay = noisy ? 0.05 : 0.3;
    for (let i = 0; i < length && start + i < out.length; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t / 0.005) * Math.exp(-t / decay);
      out[start + i] += 0.3 * env * (noisy ? noise() : Math.sin(2 * Math.PI * hz! * t));
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]);
  return out;
}
