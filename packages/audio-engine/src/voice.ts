// One sounding event: a source (oscillator, noise, FM or sample), then low-pass, high-pass, ADSR, gain and
// pan, written into the dry bus and the delay and reverb sends.

import { Biquad } from './biquad.ts';
import { Adsr } from './envelope.ts';
import { saw, square, triangle, TWO_PI } from './oscillators.ts';
import { DEFAULTS, midiToHz, type SoundParams } from './params.ts';
import { Xorshift32 } from './random.ts';

/** A sample: one Float32Array per channel (1 or 2) at its own sample rate. */
export type Sample = { channels: Float32Array[]; sampleRate: number };
export type SampleBank = Record<string, Sample>;

/** The buses a voice writes into, each a Float64Array the length of the current block. */
export type Buses = {
  dryL: Float64Array; dryR: Float64Array;
  delayL: Float64Array; delayR: Float64Array;
  reverbL: Float64Array; reverbR: Float64Array;
};

type Source = (out: [number, number]) => boolean; // writes L and R, returns false when the source has ended

export class Voice {
  done = false;
  /** The mixer track it sounds on (B-033), if any. */
  readonly track: number | undefined;
  /** The highest absolute dry sample it wrote since the engine last read it; the engine resets it. */
  peak = 0;
  private readonly env: Adsr;
  private readonly source: Source;
  private readonly lpL?: Biquad; private readonly lpR?: Biquad;
  private readonly hpL?: Biquad; private readonly hpR?: Biquad;
  private readonly gainL: number;
  private readonly gainR: number;
  private readonly delaySend: number;
  private readonly reverbSend: number;
  private readonly frame: [number, number] = [0, 0];

  constructor(p: SoundParams, gateSamples: number, sampleRate: number, seed: number, samples: SampleBank) {
    this.env = new Adsr(p.attack ?? DEFAULTS.attack, p.decay ?? DEFAULTS.decay, p.sustain ?? DEFAULTS.sustain,
      p.release ?? DEFAULTS.release, gateSamples, sampleRate);
    this.source = makeSource(p, sampleRate, seed, samples);
    if (p.lpf !== undefined) {
      this.lpL = new Biquad('lowpass', p.lpf, p.lpq ?? DEFAULTS.lpq, sampleRate);
      this.lpR = new Biquad('lowpass', p.lpf, p.lpq ?? DEFAULTS.lpq, sampleRate);
    }
    if (p.hpf !== undefined) {
      this.hpL = new Biquad('highpass', p.hpf, p.hpq ?? DEFAULTS.hpq, sampleRate);
      this.hpR = new Biquad('highpass', p.hpf, p.hpq ?? DEFAULTS.hpq, sampleRate);
    }
    // Equal-power pan: at the centre each side gets cos(π/4) ≈ 0.707.
    const pan = Math.min(Math.max(p.pan ?? DEFAULTS.pan, 0), 1);
    const gain = (p.gain ?? DEFAULTS.gain) * (p.postgain ?? 1);
    this.gainL = gain * Math.cos((pan * Math.PI) / 2);
    this.gainR = gain * Math.sin((pan * Math.PI) / 2);
    this.track = p.track;
    this.delaySend = p.delay ?? 0;
    this.reverbSend = p.room ?? 0;
  }

  /** Starts the release now, for a voice held open (Engine.hold). */
  release() {
    this.env.close();
  }

  /** Renders samples [from, to) of the current block into the buses. */
  render(b: Buses, from: number, to: number) {
    const f = this.frame;
    for (let i = from; i < to; i++) {
      if (!this.source(f)) { this.done = true; return; }
      let l = f[0];
      let r = f[1];
      if (this.lpL) { l = this.lpL.next(l); r = this.lpR!.next(r); }
      if (this.hpL) { l = this.hpL.next(l); r = this.hpR!.next(r); }
      const e = this.env.next();
      if (this.env.done) { this.done = true; return; }
      l *= e * this.gainL;
      r *= e * this.gainR;
      b.dryL[i] += l; b.dryR[i] += r;
      const a = Math.max(Math.abs(l), Math.abs(r));
      if (a > this.peak) this.peak = a;
      if (this.delaySend) { b.delayL[i] += l * this.delaySend; b.delayR[i] += r * this.delaySend; }
      if (this.reverbSend) { b.reverbL[i] += l * this.reverbSend; b.reverbR[i] += r * this.reverbSend; }
    }
  }
}

function makeSource(p: SoundParams, sampleRate: number, seed: number, samples: SampleBank): Source {
  const s = p.s ?? DEFAULTS.s;
  const hz = p.freq ?? midiToHz(p.note ?? 60);
  const dt = Math.min(hz / sampleRate, 0.5);
  let phase = 0;
  const advance = () => { phase += dt; if (phase >= 1) phase -= 1; };
  const mono = (fn: () => number): Source => (out) => { const v = fn(); out[0] = v; out[1] = v; return true; };

  switch (s) {
    case 'sine': return mono(() => { const v = Math.sin(TWO_PI * phase); advance(); return v; });
    case 'sawtooth': return mono(() => { const v = saw(phase, dt); advance(); return v; });
    case 'square': return mono(() => { const v = square(phase, dt); advance(); return v; });
    case 'triangle': return mono(() => { const v = triangle(phase, dt); advance(); return v; });
    case 'noise': {
      const rng = new Xorshift32(p.seed ?? seed);
      return mono(() => rng.next());
    }
    case 'fm': {
      // Two-operator phase modulation (Chowning 1973): a sine carrier whose phase a sine modulator moves.
      const ratio = p.fmh ?? DEFAULTS.fmh;
      const index = p.fmi ?? DEFAULTS.fmi;
      const mdt = dt * ratio;
      let mphase = 0;
      return mono(() => {
        const v = Math.sin(TWO_PI * phase + index * Math.sin(TWO_PI * mphase));
        advance();
        mphase += mdt; if (mphase >= 1) mphase -= Math.floor(mphase);
        return v;
      });
    }
  }
  // Own properties only, so "constructor" or "__proto__" is an unknown sound too (B-098).
  const sample = Object.hasOwn(samples, s) ? samples[s] : undefined;
  if (!sample) return () => false; // unknown sound: silent, ends at once
  // Sampler: linear interpolation; `note` transposes relative to C4 (60).
  const step = (p.speed ?? DEFAULTS.speed) * (sample.sampleRate / sampleRate) *
    (p.note === undefined ? 1 : 2 ** ((p.note - 60) / 12));
  const left = sample.channels[0];
  const right = sample.channels[1] ?? left;
  let pos = 0;
  return (out) => {
    const i = Math.floor(pos);
    if (step <= 0 || i >= left.length) return false;
    const frac = pos - i;
    const j = i + 1 < left.length ? i + 1 : i;
    out[0] = left[i] + (left[j] - left[i]) * frac;
    out[1] = right[i] + (right[j] - right[i]) * frac;
    pos += step;
    return true;
  };
}
