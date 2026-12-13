import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CASES, DURATION, SAMPLE_RATE, SEED, STRESS_16, testSample } from '../test/cases.ts';
import { differenceDb } from '../test/compare.ts';
import { BLOCK, CEILING, Engine, KNEE, renderOffline, softClip } from './engine.ts';
import { harmonics } from './oscillators.ts';
import { decodeWav, encodeWav } from './wav.ts';
import { soundEvents, noteNumber } from './from-core.ts';
import { query, r, type PatternNode } from '@creamymusic/core';

const render = (events: (typeof CASES)[string]) =>
  renderOffline(events, { sampleRate: SAMPLE_RATE, duration: DURATION, seed: SEED, samples: testSample() });

describe('golden references (render vs committed WAV, ≤ −60 dB)', () => {
  for (const [name, events] of Object.entries(CASES)) {
    it(name, () => {
      const reference = decodeWav(readFileSync(new URL(`../test/golden/${name}.wav`, import.meta.url)));
      expect(reference.sampleRate).toBe(SAMPLE_RATE);
      expect(reference.channels).toHaveLength(2);
      const db = differenceDb(render(events), reference.channels);
      expect(db).toBeLessThanOrEqual(-60);
    });
  }
});

describe('determinism', () => {
  it('renders the seeded noise identically twice, and differently with another seed', () => {
    const a = render(CASES['source-noise']);
    const b = render(CASES['source-noise']);
    expect(Buffer.from(a[0].buffer).equals(Buffer.from(b[0].buffer))).toBe(true);
    const c = renderOffline(CASES['source-noise'], { sampleRate: SAMPLE_RATE, duration: DURATION, seed: SEED + 1 });
    expect(differenceDb(c, a)).toBeGreaterThan(-10);
  });
});

/** Power of x at frequency f (an exact number of cycles over x), by projection onto sin and cos. */
function power(x: Float32Array, f: number, sampleRate: number): number {
  let re = 0;
  let im = 0;
  for (let i = 0; i < x.length; i++) {
    const w = (2 * Math.PI * f * i) / sampleRate;
    re += x[i] * Math.cos(w);
    im += x[i] * Math.sin(w);
  }
  return f === 0 ? (re * re) / x.length ** 2 : (2 * (re * re + im * im)) / x.length ** 2;
}

describe('band-limited oscillators', () => {
  // One second holds exactly 5000 cycles, so every in-band harmonic sits on a bin and everything that is not
  // a harmonic of 5 kHz (total power minus the harmonics, by Parseval) is aliasing.
  for (const s of ['sawtooth', 'square', 'triangle']) {
    it(`a 5 kHz ${s} at 44.1 kHz keeps aliasing energy at least 40 dB below the fundamental`, () => {
      const f0 = 5000;
      const [x] = renderOffline([{ time: 0, duration: 2, params: { s, freq: f0, gain: 1, attack: 0 } }],
        { sampleRate: SAMPLE_RATE, duration: 1 });
      let total = 0;
      for (const v of x) total += v * v;
      total /= x.length;
      let inBand = 0;
      for (let k = 0; k * f0 < SAMPLE_RATE / 2; k++) inBand += power(x, k * f0, SAMPLE_RATE);
      const fundamental = power(x, f0, SAMPLE_RATE);
      const aliasDb = 10 * Math.log10(Math.max(total - inBand, 1e-30) / fundamental);
      expect(fundamental).toBeGreaterThan(0.1);
      expect(aliasDb).toBeLessThanOrEqual(-40);
    });
  }

  it('uses only harmonics below Nyquist', () => {
    expect(harmonics(5000 / 44100)).toBe(4);
    expect(harmonics(0.25)).toBe(1); // 11025 Hz: the 2nd harmonic would sit on Nyquist
  });
});

describe('processors behave as described', () => {
  const rms = (x: Float32Array, from = 0, to = x.length) => {
    let s = 0;
    for (let i = from; i < to; i++) s += x[i] * x[i];
    return Math.sqrt(s / (to - from));
  };

  it('pan 0 is hard left, pan 1 hard right, centre is equal power', () => {
    const at = (pan: number) => renderOffline([{ time: 0, duration: 0.1, params: { pan } }], { sampleRate: 44100, duration: 0.1 });
    const [l0, r0] = at(0);
    const [l1] = at(1);
    const [lc, rc] = at(0.5);
    expect(rms(r0)).toBeLessThan(1e-6);
    expect(rms(l1)).toBeLessThan(1e-6);
    expect(rms(lc) / rms(l0)).toBeCloseTo(Math.SQRT1_2, 5);
    expect(rms(rc)).toBeCloseTo(rms(lc), 9);
  });

  it('lpf removes highs and hpf removes lows', () => {
    const [dry] = renderOffline([{ time: 0, duration: 0.5, params: { s: 'sawtooth', note: 45 } }], { sampleRate: 44100, duration: 0.5 });
    const [lp] = renderOffline([{ time: 0, duration: 0.5, params: { s: 'sawtooth', note: 45, lpf: 200 } }], { sampleRate: 44100, duration: 0.5 });
    const [hp] = renderOffline([{ time: 0, duration: 0.5, params: { s: 'sawtooth', note: 45, hpf: 5000 } }], { sampleRate: 44100, duration: 0.5 });
    expect(rms(lp)).toBeLessThan(rms(dry));
    expect(rms(hp)).toBeLessThan(rms(dry) * 0.2);
  });

  it('ADSR holds the sustain level and is silent after the release', () => {
    const [x] = renderOffline([{ time: 0, duration: 0.2, params: { s: 'sine', freq: 1000, gain: 1, pan: 0, attack: 0.01, decay: 0.01, sustain: 0.5, release: 0.05 } }],
      { sampleRate: 44100, duration: 0.4 });
    expect(rms(x, 4410, 8820)).toBeCloseTo(0.5 * Math.SQRT1_2, 2);
    expect(rms(x, Math.round(0.26 * 44100))).toBe(0);
  });

  it('delay repeats the sound after delaytime', () => {
    const [x] = renderOffline([{ time: 0, duration: 0.02, params: { s: 'sine', freq: 1000, release: 0.001, delay: 1, delaytime: 0.1, delayfeedback: 0 } }],
      { sampleRate: 44100, duration: 0.2 });
    expect(rms(x, 2000, 4410)).toBe(0);
    expect(rms(x, 4410, 5200)).toBeGreaterThan(0.1);
  });

  it('reverb leaves a tail after the dry sound ends', () => {
    const [x] = renderOffline([{ time: 0, duration: 0.05, params: { s: 'noise', release: 0.001, room: 1, roomsize: 0.8 } }],
      { sampleRate: 44100, duration: 0.5 });
    expect(rms(x, Math.round(0.3 * 44100))).toBeGreaterThan(1e-3);
  });
});

describe('wav and core adapter', () => {
  it('round-trips stereo 16-bit WAV', () => {
    const l = Float32Array.from([0, 0.5, -0.5, 1]);
    const r = Float32Array.from([1, -1, 0.25, 0]);
    const back = decodeWav(encodeWav([l, r], 44100));
    expect(back.sampleRate).toBe(44100);
    expect(back.channels[0][1]).toBeCloseTo(0.5, 4);
    expect(back.channels[1][1]).toBeCloseTo(-1, 4);
  });

  it('turns core pattern events into timed sound events', () => {
    const tree: PatternNode = { id: 'r', type: 'seq', children: [
      { id: 'a', type: 'atom', value: 'c4' }, { id: 'b', type: 'atom', value: 'hh' }, { id: 'c', type: 'atom', value: 67 },
    ] };
    const events = soundEvents(query(tree, r(0), r(1)), 0.5, { s: 'sawtooth' });
    expect(events.map((e) => [e.time, e.params.note, e.params.s])).toEqual([
      [0, 60, 'sawtooth'], [2 / 3, undefined, 'hh'], [4 / 3, 67, 'sawtooth'],
    ]);
    expect(noteNumber('eb3')).toBe(51);
  });
});

describe('master soft clipper (B-081)', () => {
  it('passes the linear range through unchanged and bends smoothly above the knee', () => {
    for (const x of [0, 0.1, -0.5, KNEE, -KNEE]) expect(softClip(x)).toBe(x);
    const h = 1e-6;
    expect((softClip(KNEE + h) - KNEE) / h).toBeCloseTo(1, 4); // the slope is continuous at the knee
    let prev = softClip(KNEE);
    for (let x = KNEE + 0.01; x < 100; x *= 1.05) {
      const y = softClip(x);
      expect(y).toBeGreaterThan(prev);
      expect(y).toBeLessThan(CEILING);
      expect(softClip(-x)).toBe(-y);
      prev = y;
    }
    expect(softClip(Infinity)).toBe(CEILING);
    expect(softClip(-Infinity)).toBe(-CEILING);
  });

  it('16 simultaneous voices at default gain peak below 1 without hard clipping', () => {
    const out = renderOffline(STRESS_16, { sampleRate: SAMPLE_RATE, duration: DURATION, seed: SEED, samples: testSample() });
    let peak = 0;
    let runs = 0;
    for (const ch of out) {
      for (let i = 0; i < ch.length; i++) {
        peak = Math.max(peak, Math.abs(ch[i]));
        // A hard clipper holds the rail for many samples; float rounding may repeat a value once at most.
        if (i > 1 && Math.abs(ch[i]) > KNEE && ch[i] === ch[i - 1] && ch[i] === ch[i - 2]) runs++;
      }
    }
    expect(peak).toBeGreaterThan(KNEE); // the sum really does exceed full scale and reaches the clipper
    expect(peak).toBeLessThan(CEILING);
    expect(runs).toBe(0);
  });
});

describe('held voices (B-078)', () => {
  const sr = 48000;
  const params = { s: 'triangle', note: 60, attack: 0.005, decay: 0.05, sustain: 0.5, release: 0.05 };
  const run = (engine: Engine, blocks: number, at?: (block: number) => void) => {
    const out: number[] = [];
    for (let b = 0; b < blocks; b++) {
      at?.(b);
      const l = new Float32Array(BLOCK), rr = new Float32Array(BLOCK);
      engine.process(l, rr);
      out.push(...l);
    }
    return out;
  };

  it('a voice held for n blocks sounds like an event of that duration', () => {
    const held = new Engine({ sampleRate: sr });
    const a = run(held, 60, (b) => {
      if (b === 0) held.hold('k', params);
      if (b === 20) held.release('k');
    });
    const timed = new Engine({ sampleRate: sr });
    timed.schedule([{ time: 0, duration: (20 * BLOCK) / sr, params }]);
    const b = run(timed, 60);
    expect(a).toEqual(b);
    expect(Math.max(...a.map(Math.abs))).toBeGreaterThan(0.1);
    expect(a.slice(-BLOCK).every((v) => v === 0)).toBe(true);
  });

  it('holds until released, and leaves scheduled events alone', () => {
    const engine = new Engine({ sampleRate: sr });
    engine.schedule([{ time: 0, duration: 0.01, params: { ...params, note: 72 } }]);
    const out = run(engine, 200, (b) => b === 0 && engine.hold('k', params));
    expect(out.slice(-BLOCK).some((v) => v !== 0)).toBe(true);
    engine.release('unknown');
    engine.release('k');
    const after = run(engine, 40);
    expect(after.slice(-BLOCK).every((v) => v === 0)).toBe(true);
  });
});

describe('mixer tracks (B-033)', () => {
  const tone = (time: number, track?: number, postgain?: number) =>
    ({ time, duration: 0.05, params: { s: 'sine' as const, note: 69, ...(track === undefined ? {} : { track }), ...(postgain === undefined ? {} : { postgain }) } });

  it('keeps a peak per track, leaves out a silent track, and resets on reading', () => {
    const engine = new Engine({ sampleRate: SAMPLE_RATE });
    engine.schedule([tone(0, 0), tone(0, 2, 0.5)]);
    const l = new Float32Array(BLOCK * 20);
    const rr = new Float32Array(BLOCK * 20);
    engine.process(l, rr);
    const peaks = engine.trackPeaks();
    expect(Object.keys(peaks)).toEqual(['0', '2']);
    expect(peaks[0]).toBeGreaterThan(0.4);
    expect(peaks[2]).toBeCloseTo(peaks[0] / 2, 6);
    expect(engine.trackPeaks()).toEqual({});
  });

  it('postgain scales a voice, and a track does not change the sound', () => {
    const base = renderOffline([tone(0)], { sampleRate: SAMPLE_RATE, duration: 0.1 });
    const tracked = renderOffline([tone(0, 3)], { sampleRate: SAMPLE_RATE, duration: 0.1 });
    const half = renderOffline([tone(0, undefined, 0.5)], { sampleRate: SAMPLE_RATE, duration: 0.1 });
    expect(Buffer.from(tracked[0].buffer).equals(Buffer.from(base[0].buffer))).toBe(true);
    const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak(half[0])).toBeCloseTo(peak(base[0]) / 2, 5);
  });

  it('carries a strip gain and pan from the pattern into the sound events', () => {
    const root: PatternNode = {
      id: 'p', type: 'pan', amount: '1', child: { id: 'g', type: 'gain', amount: '1/2', child: { id: 'a', type: 'atom', value: 'bd' } },
    };
    expect(soundEvents(query(root, r(0), r(1)), 1)[0].params).toEqual({ s: 'bd', postgain: 0.5, pan: 1 });
  });
});
