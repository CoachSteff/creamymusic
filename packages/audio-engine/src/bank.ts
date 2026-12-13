// The one path from the sample bank's files to the engine's samples, shared by the browser and Node (B-117), so
// a headless render and the studio play the same numbers. A strict 16-bit PCM WAV reader (RIFF/WAVE: a "fmt "
// chunk, then a "data" chunk; other chunks such as LIST or junk are skipped) and a deterministic resampler: cubic
// Hermite (Catmull-Rom) interpolation with positions kept as exact integer ratios. It uses only + - * / and
// floor, which IEEE 754 rounds the same on every engine, never Math.sin or the like (the B-081 discipline).
// The resampler has no anti-aliasing filter: the bank is 44.1 and 48 kHz drums, so the ratios stay near 1.

import type { SoundEvent } from './params.ts';
import type { Sample, SampleBank } from './voice.ts';

export type ManifestFile = { file: string; sha256: string; bytes: number; origin: string };
export type ManifestSound = { name: string; licence: string; pack: string; gain?: number; files: ManifestFile[] };
export type Manifest = {
  version: 1;
  packs: Record<string, { name: string; licence: string; source: string; licenceUrl: string }>;
  sounds: ManifestSound[];
};

/** What a player knows about a loaded bank: how many files each name has, and its default gain. */
export type BankIndex = { counts: Record<string, number>; gains: Record<string, number> };
export type LoadedBank = { index: BankIndex; samples: SampleBank; failed: string[] };

/** The engine's key for file `index` of `name`. */
export const sampleKey = (name: string, index: number) => `${name}:${index}`;

/** Runs one of the step generators below to its end and returns what it returns. */
function finish<T>(steps: Generator<void, T, void>): T {
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** Reads a 16-bit PCM WAV, mono or stereo (a third channel on is dropped): each value is int16 / 32768. */
export function readPcmWav(input: Uint8Array | ArrayBuffer): Sample {
  return finish(readPcmWavSteps(input, Infinity));
}

/** readPcmWav in pieces: it pauses after every `chunk` frames it converts (B-132). */
export function* readPcmWavSteps(input: Uint8Array | ArrayBuffer, chunk: number): Generator<void, Sample, void> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let fmt: { channels: number; sampleRate: number } | undefined;
  let at = 12;
  while (at + 8 <= bytes.length) {
    const id = tag(at);
    const size = v.getUint32(at + 4, true);
    const body = at + 8;
    if (body + size > bytes.length) throw new Error(`the "${id}" chunk runs past the end of the file`);
    if (id === 'fmt ') {
      if (size < 16) throw new Error('the fmt chunk is too short');
      const format = v.getUint16(body, true);
      const channels = v.getUint16(body + 2, true);
      const sampleRate = v.getUint32(body + 4, true);
      const bits = v.getUint16(body + 14, true);
      if (format !== 1 || bits !== 16) throw new Error(`only 16-bit PCM is supported, got format ${format} at ${bits} bits`);
      if (channels < 1) throw new Error('the fmt chunk has no channels');
      if (v.getUint16(body + 12, true) !== channels * 2) throw new Error('the fmt chunk block align does not match 16-bit samples');
      if (sampleRate < 1) throw new Error('the fmt chunk has no sample rate');
      fmt = { channels, sampleRate };
    } else if (id === 'data') {
      if (!fmt) throw new Error('the data chunk comes before the fmt chunk');
      const frames = Math.floor(size / (2 * fmt.channels));
      if (frames === 0) throw new Error('the data chunk holds no audio');
      const kept = Math.min(fmt.channels, 2);
      const channels = Array.from({ length: kept }, () => new Float32Array(frames));
      for (let start = 0; start < frames; start += chunk) {
        const end = Math.min(frames, start + chunk);
        for (let i = start; i < end; i++) {
          const p = body + i * fmt.channels * 2;
          for (let c = 0; c < kept; c++) channels[c][i] = v.getInt16(p + c * 2, true) / 32768;
        }
        if (end < frames) yield;
      }
      return { channels, sampleRate: fmt.sampleRate };
    }
    at = body + size + (size % 2);
  }
  throw new Error(fmt ? 'no data chunk' : 'no fmt chunk');
}

/** Resamples `sample` to `rate` Hz. Output frame i reads the input at i · from / to. */
export function resample(sample: Sample, rate: number): Sample {
  return finish(resampleSteps(sample, rate, Infinity));
}

/** resample in pieces: it pauses after every `chunk` output frames of each channel (B-132). */
export function* resampleSteps(sample: Sample, rate: number, chunk: number): Generator<void, Sample, void> {
  const from = sample.sampleRate;
  if (!Number.isInteger(rate) || rate < 1) throw new RangeError(`rate must be a positive whole number, got ${rate}`);
  if (from === rate) return { channels: sample.channels.map((c) => c.slice()), sampleRate: rate };
  const n = sample.channels[0].length;
  const length = Math.floor(((n - 1) * rate) / from) + 1;
  const channels: Float32Array[] = [];
  for (const x of sample.channels) {
    const y = new Float32Array(length);
    const at = (k: number) => x[k < 0 ? 0 : k >= n ? n - 1 : k];
    for (let start = 0; start < length; start += chunk) {
      const end = Math.min(length, start + chunk);
      for (let i = start; i < end; i++) {
        const num = i * from; // exact: both are whole numbers well under 2^53
        const k = Math.floor(num / rate);
        const t = (num - k * rate) / rate;
        const p0 = at(k - 1);
        const p1 = at(k);
        const p2 = at(k + 1);
        const p3 = at(k + 2);
        y[i] = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
      }
      if (end < length) yield;
    }
    channels.push(y);
  }
  return { channels, sampleRate: rate };
}

/**
 * Decodes a whole bank at `rate`: `bytes[i][j]` holds file j of sound i, or undefined when it could not be read.
 * A missing or unreadable file is listed in `failed` and reported to `warn`; the rest of the bank still loads.
 */
export function decodeBank(manifest: Manifest, bytes: (Uint8Array | ArrayBuffer | undefined)[][], rate: number,
  warn: (message: string) => void = () => {}): LoadedBank {
  return finish(decodeSteps(manifest, bytes, rate, warn, Infinity));
}

/**
 * decodeBank in pieces: it pauses after each file it decodes or skips, and inside a file after every `chunk`
 * frames, so a browser can give the main thread back between them (B-132). Run to the end, it is decodeBank.
 */
export function* decodeSteps(manifest: Manifest, bytes: (Uint8Array | ArrayBuffer | undefined)[][], rate: number,
  warn: (message: string) => void = () => {}, chunk = Infinity): Generator<void, LoadedBank, void> {
  const index: BankIndex = { counts: {}, gains: {} };
  const samples: SampleBank = {};
  const failed: string[] = [];
  for (const [i, sound] of manifest.sounds.entries()) {
    const ok: Sample[] = [];
    for (const [j, f] of sound.files.entries()) {
      const data = bytes[i]?.[j];
      if (!data) {
        failed.push(f.file);
        warn(`sample ${f.file} is missing; skipped`);
      } else {
        try {
          ok.push(yield* resampleSteps(yield* readPcmWavSteps(data, chunk), rate, chunk));
        } catch (e) {
          failed.push(f.file);
          warn(`sample ${f.file} could not be decoded (${e instanceof Error ? e.message : String(e)}); skipped`);
        }
      }
      yield;
    }
    if (ok.length === 0) continue;
    index.counts[sound.name] = ok.length;
    if (sound.gain !== undefined) index.gains[sound.name] = sound.gain;
    ok.forEach((s, j) => { samples[sampleKey(sound.name, j)] = s; });
  }
  return { index, samples, failed };
}

/**
 * Points an event whose sound is in the bank at its sample: "bd" is bd:0, "bd:3" the fourth file, wrapping
 * around, with the bank's gain unless the pattern set one. Other events come back as they are.
 */
export function bankVoice(event: SoundEvent, bank: BankIndex): SoundEvent {
  const s = event.params.s;
  if (s === undefined) return event;
  const colon = s.indexOf(':');
  const name = colon < 0 ? s : s.slice(0, colon);
  // Own properties only: "constructor" is not in the bank, and must not become "constructor:NaN" (B-098).
  const count = Object.hasOwn(bank.counts, name) ? bank.counts[name] : 0;
  if (!count) return event;
  const n = colon < 0 ? 0 : Math.floor(Number(s.slice(colon + 1))) || 0;
  const params = { ...event.params, s: sampleKey(name, ((n % count) + count) % count) };
  if (params.gain === undefined && Object.hasOwn(bank.gains, name)) params.gain = bank.gains[name];
  return { ...event, params };
}

/** A 32-bit FNV-1a hash of a sample's rate and the bytes of its Float32 channels, as 8 hex digits. */
export function sampleHash(sample: Sample): string {
  return finish(sampleHashSteps(sample, Infinity));
}

/** sampleHash in pieces: it pauses after every `chunk` frames of each channel (B-132). */
export function* sampleHashSteps(sample: Sample, chunk: number): Generator<void, string, void> {
  let h = 0x811c9dc5;
  const mix = (b: number) => { h = Math.imul(h ^ b, 0x01000193); };
  for (let k = 0; k < 4; k++) mix((sample.sampleRate >>> (8 * k)) & 0xff);
  for (const c of sample.channels) {
    const b = new Uint8Array(c.buffer, c.byteOffset, c.byteLength);
    const step = chunk * 4; // four bytes a frame
    for (let start = 0; start < b.length; start += step) {
      const end = Math.min(b.length, start + step);
      for (let i = start; i < end; i++) mix(b[i]);
      if (end < b.length) yield;
    }
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
