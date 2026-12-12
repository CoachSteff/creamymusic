// The golden cases: one per source (7), one per processor (6) and one for the master soft clipper (B-081). Each renders 0.5 s of stereo at 44.1 kHz.
// Regenerate the committed references with `npm run golden -w @creamymusic/audio-engine`.

import type { SoundEvent } from '../src/params.ts';
import type { SampleBank } from '../src/voice.ts';

export const SAMPLE_RATE = 44100;
export const DURATION = 0.5;
export const SEED = 42;

/** A self-made test sample, computed rather than recorded: a 0.2 s decaying two-partial pluck at 220 Hz. */
export function testSample(sampleRate = 22050): SampleBank {
  const n = Math.round(0.2 * sampleRate);
  const data = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    data[i] = Math.exp(-t * 18) * (0.7 * Math.sin(2 * Math.PI * 220 * t) + 0.3 * Math.sin(2 * Math.PI * 660 * t));
  }
  return { pluck: { channels: [data], sampleRate } };
}

/** 16 simultaneous voices at default gain and pan: eight sines in phase on A3, then one of each source. */
export const STRESS_16: SoundEvent[] = [
  ...Array.from({ length: 8 }, () => ({ time: 0.01, duration: 0.3, params: { s: 'sine', note: 57 } })),
  ...['sawtooth', 'square', 'triangle', 'fm', 'noise', 'pluck', 'sine', 'square'].map((s, i) =>
    ({ time: 0.01, duration: 0.3, params: { s, note: 45 + 7 * i } })),
];

const one = (params: SoundEvent['params'], duration = 0.3): SoundEvent[] => [{ time: 0.01, duration, params }];

export const CASES: Record<string, SoundEvent[]> = {
  // Sources
  'source-sine': one({ s: 'sine', note: 69 }),
  'source-sawtooth': one({ s: 'sawtooth', note: 45 }),
  'source-square': one({ s: 'square', note: 57 }),
  'source-triangle': one({ s: 'triangle', note: 57 }),
  'source-noise': one({ s: 'noise', gain: 0.5 }),
  'source-fm': one({ s: 'fm', note: 57, fmh: 2, fmi: 3 }),
  'source-sample': [
    { time: 0.01, duration: 0.25, params: { s: 'pluck' } },
    { time: 0.25, duration: 0.2, params: { s: 'pluck', speed: 1.5, gain: 0.6 } },
  ],
  // Processors
  'proc-adsr': one({ s: 'sawtooth', note: 48, attack: 0.05, decay: 0.1, sustain: 0.4, release: 0.15 }, 0.2),
  'proc-lpf': one({ s: 'sawtooth', note: 45, lpf: 800, lpq: 8, gain: 0.25 }),
  'proc-hpf': one({ s: 'sawtooth', note: 45, hpf: 2000, hpq: 4, gain: 0.4 }),
  'proc-delay': one({ s: 'triangle', note: 72, release: 0.02, delay: 0.6, delaytime: 0.125, delayfeedback: 0.5 }, 0.05),
  'proc-reverb': one({ s: 'square', note: 64, gain: 0.5, room: 0.8, roomsize: 0.7 }, 0.1),
  'proc-pan': [
    { time: 0.01, duration: 0.2, params: { s: 'sine', note: 60, pan: 0 } },
    { time: 0.25, duration: 0.2, params: { s: 'sine', note: 67, pan: 0.85, gain: 0.5 } },
  ],
  // Master: 16 voices at default gain sound at once (sum ≈ 9× full scale) and must bend, not hard-clip.
  'master-16-voices': STRESS_16,
};

/** The render() check (B-051): a pattern document rendered by Node and by the browser through the same function. */
export const RENDER_CYCLES = 4;
export const RENDER_DOC = {
  version: 1,
  root: {
    id: 'root', type: 'stack', children: [
      { id: 'kick', type: 'euclid', pulses: 3, steps: 8, rotation: 0, child: { id: 'c2', type: 'atom', value: 'c2' } },
      { id: 'top', type: 'seq', children: [
        { id: 'rest', type: 'silence' },
        { id: 'alt', type: 'alternate', children: [
          { id: 'noise', type: 'atom', value: 'noise' },
          { id: 'fm', type: 'atom', value: 'fm' },
        ] },
        { id: 'a4', type: 'atom', value: 'a4' },
      ] },
    ],
  },
};
