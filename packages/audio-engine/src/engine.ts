// The engine: schedules events, runs voices block by block, mixes the delay and reverb buses and soft-clips
// the sum (softClip) so overlapping voices never hard-clip.
// It is pure TypeScript over Float32Array blocks, so the same code renders offline in Node and inside an
// AudioWorkletProcessor in the browser.

import { StereoDelay, Reverb } from './effects.ts';
import { DEFAULTS, type SoundEvent, type SoundParams } from './params.ts';
import { Voice, type Buses, type SampleBank } from './voice.ts';

export type EngineOptions = { sampleRate: number; seed?: number; samples?: SampleBank };

type Pending = { start: number; gate: number; event: SoundEvent; index: number };

/** The WebAudio render quantum; Node renders in the same block size so both paths split work alike. */
export const BLOCK = 128;

export class Engine {
  readonly sampleRate: number;
  private readonly seed: number;
  private readonly samples: SampleBank;
  private pending: Pending[] = [];
  private next = 0;
  private voices: Voice[] = [];
  private frame = 0;
  private scheduled = 0;
  private readonly delay: StereoDelay;
  private readonly reverb: Reverb;
  private buses: Buses;
  private readonly tmp: [number, number] = [0, 0];
  private readonly held = new Map<string, Voice>();
  private readonly peaks = new Map<number, number>();

  constructor(opts: EngineOptions) {
    this.sampleRate = opts.sampleRate;
    this.seed = opts.seed ?? 1;
    this.samples = opts.samples ?? {};
    this.delay = new StereoDelay(opts.sampleRate);
    this.reverb = new Reverb(opts.sampleRate);
    this.buses = makeBuses(BLOCK);
  }

  /** Adds events (times in seconds from the engine's start). Events may arrive in any order. */
  schedule(events: SoundEvent[]) {
    for (const event of events) {
      this.pending.push({
        start: Math.round(event.time * this.sampleRate),
        gate: Math.max(0, Math.round(event.duration * this.sampleRate)),
        event,
        index: this.scheduled++,
      });
    }
    const rest = this.pending.slice(this.next).sort((a, b) => a.start - b.start || a.index - b.index);
    this.pending = rest;
    this.next = 0;
  }

  /**
   * Starts a voice at the next block that holds its gate open until release(id): a live note (B-078). Holding an
   * id that is already held releases the old voice first. Scheduled events are not touched.
   */
  hold(id: string, params: SoundParams) {
    this.release(id);
    const voice = new Voice(params, Infinity, this.sampleRate, (Math.imul(this.seed, 1000003) + this.scheduled++) | 0, this.samples);
    this.voices.push(voice);
    this.held.set(id, voice);
  }

  /** Releases the voice held as `id`; nothing happens for an unknown id. */
  release(id: string) {
    this.held.get(id)?.release();
    this.held.delete(id);
  }

  /**
   * The highest absolute sample each mixer track's voices wrote into the dry bus since the last call, by track
   * (B-033): what a strip's meter shows. A track that sounded nothing is left out. Reading resets the peaks.
   */
  trackPeaks(): Record<number, number> {
    const out = Object.fromEntries(this.peaks);
    this.peaks.clear();
    return out;
  }

  private notePeak(v: Voice) {
    if (v.track === undefined) return;
    this.peaks.set(v.track, Math.max(this.peaks.get(v.track) ?? 0, v.peak));
    v.peak = 0;
  }

  /** Renders the next left.length frames into left and right (overwriting them). */
  process(left: Float32Array, right: Float32Array) {
    const n = left.length;
    if (this.buses.dryL.length !== n) this.buses = makeBuses(n);
    const b = this.buses;
    for (const bus of Object.values(b)) bus.fill(0);
    const end = this.frame + n;

    // Voices from earlier blocks render first, in start order, then new voices begin at their exact sample.
    for (const v of this.voices) {
      v.render(b, 0, n);
      this.notePeak(v);
    }
    this.voices = this.voices.filter((v) => !v.done);
    while (this.next < this.pending.length && this.pending[this.next].start < end) {
      const p = this.pending[this.next++];
      const params = p.event.params;
      if (params.delay) {
        this.delay.setTime(params.delaytime ?? DEFAULTS.delaytime);
        this.delay.feedback = params.delayfeedback ?? DEFAULTS.delayfeedback;
      }
      if (params.room) this.reverb.setSize(params.roomsize ?? DEFAULTS.roomsize);
      const voice = new Voice(params, p.gate, this.sampleRate, (Math.imul(this.seed, 1000003) + p.index) | 0, this.samples);
      voice.render(b, Math.max(0, p.start - this.frame), n);
      this.notePeak(voice);
      if (!voice.done) this.voices.push(voice);
    }

    const t = this.tmp;
    for (let i = 0; i < n; i++) {
      let l = b.dryL[i];
      let r = b.dryR[i];
      this.delay.next(b.delayL[i], b.delayR[i], t);
      l += t[0]; r += t[1];
      this.reverb.next(b.reverbL[i], b.reverbR[i], t);
      l += t[0]; r += t[1];
      left[i] = softClip(l);
      right[i] = softClip(r);
    }
    this.frame = end;
  }
}

/** Below this level the master stage passes samples through unchanged. */
export const KNEE = 0.85;
/** The ceiling the master stage approaches but never reaches (−0.09 dBFS). */
export const CEILING = 0.99;
const K = CEILING - KNEE;

/**
 * The master stage: a static soft clipper at unity gain, so voices that sum past full scale bend instead of
 * hard clipping. Linear up to KNEE; above it y = CEILING − K² / (|x| − KNEE + K), which meets the line with the
 * same value and slope at the knee and rises towards CEILING without reaching it. Only + − × ÷, so every
 * IEEE-754 engine (Node and any browser) computes the same bits, unlike Math.tanh, whose precision the
 * ECMAScript spec leaves to the implementation.
 */
export function softClip(x: number): number {
  if (x > KNEE) return CEILING - (K * K) / (x - KNEE + K);
  if (x < -KNEE) return -CEILING + (K * K) / (-x - KNEE + K);
  return x;
}

function makeBuses(n: number): Buses {
  const f = () => new Float64Array(n);
  return { dryL: f(), dryR: f(), delayL: f(), delayR: f(), reverbL: f(), reverbR: f() };
}

export type RenderOptions = EngineOptions & { duration: number };

/** Renders events offline to two Float32Arrays (left, right) of round(duration · sampleRate) frames. */
export function renderOffline(events: SoundEvent[], opts: RenderOptions): [Float32Array, Float32Array] {
  const total = Math.round(opts.duration * opts.sampleRate);
  const left = new Float32Array(total);
  const right = new Float32Array(total);
  const engine = new Engine(opts);
  engine.schedule(events);
  for (let at = 0; at < total; at += BLOCK) {
    const n = Math.min(BLOCK, total - at);
    engine.process(left.subarray(at, at + n), right.subarray(at, at + n));
  }
  return [left, right];
}
