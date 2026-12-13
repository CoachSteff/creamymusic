// The one render path: a pattern document in, stereo audio and its timing out. Node renders with renderOffline;
// the browser passes `workletUrl` and the same events go through renderInBrowser (OfflineAudioContext + the
// AudioWorklet Engine). Both produce the same samples.

import { assertDocument, isValidCps, MAX_CPS, MIN_CPS, query, r, type PatternDocument } from '@creamymusic/core';
import { bankVoice, type BankIndex } from './bank.ts';
import { renderInBrowser } from './browser.ts';
import { renderOffline } from './engine.ts';
import { soundEvents } from './from-core.ts';
import type { SoundParams } from './params.ts';
import type { SampleBank } from './voice.ts';

/** Default tempo in cycles per second (PRD: 0.5 cps, one cycle every two seconds). */
export const DEFAULT_CPS = 0.5;
export const DEFAULT_SAMPLE_RATE = 44100;

export type RenderSpec = {
  /** Whole cycles to render, from cycle 0. */
  cycles: number;
  cps?: number;
  sampleRate?: number;
  seed?: number;
  samples?: SampleBank;
  /** The bank `samples` came from: sound names in it play their samples ("bd" is bd:0, see bankVoice). */
  bank?: BankIndex;
  /** Parameters every event starts from (see soundEvents). */
  defaults?: SoundParams;
  /** Set in the browser: the bundled worklet.ts module. Without it the render runs in-process (Node). */
  workletUrl?: string;
};

/** The fields B-020 benchmarks: wall time of the render and its size. */
export type RenderStats = { renderMs: number; cycles: number; frames: number; sampleRate: number };
export type RenderResult = RenderStats & { channels: [Float32Array, Float32Array] };

/** Frames for `cycles` at `cps`: round(cycles / cps × sampleRate). */
export const frameCount = (cycles: number, cps: number, sampleRate: number) => Math.round((cycles / cps) * sampleRate);

export async function render(doc: unknown, spec: RenderSpec): Promise<RenderResult> {
  assertDocument(doc);
  const cps = spec.cps ?? DEFAULT_CPS;
  const sampleRate = spec.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const { cycles } = spec;
  if (!Number.isInteger(cycles) || cycles < 1) throw new RangeError(`cycles must be a positive whole number, got ${cycles}`);
  if (!isValidCps(cps)) throw new RangeError(`cps must be a number from ${MIN_CPS} to ${MAX_CPS}, got ${cps}`);
  if (!Number.isInteger(sampleRate) || sampleRate < 3000 || sampleRate > 768000) {
    throw new RangeError(`sampleRate must be a whole number from 3000 to 768000, got ${sampleRate}`);
  }
  const start = performance.now();
  const { bank } = spec;
  const sounds = soundEvents(query((doc as PatternDocument).root, r(0), r(cycles)), cps, spec.defaults);
  const events = bank ? sounds.map((e) => bankVoice(e, bank)) : sounds;
  const opts = { sampleRate, duration: frameCount(cycles, cps, sampleRate) / sampleRate, seed: spec.seed, samples: spec.samples };
  const channels = spec.workletUrl
    ? await renderInBrowser(events, { ...opts, workletUrl: spec.workletUrl })
    : renderOffline(events, opts);
  const renderMs = performance.now() - start;
  return { renderMs, cycles, frames: channels[0].length, sampleRate, channels };
}
