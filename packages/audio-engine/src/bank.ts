// The one path from the sample bank's files to the engine's samples, shared by the browser and Node (B-117), so
// a headless render and the studio play the same numbers. A strict 16-bit PCM WAV reader (RIFF/WAVE: a "fmt "
// chunk, then a "data" chunk; other chunks such as LIST or junk are skipped) and a deterministic resampler: cubic
// Hermite (Catmull-Rom) interpolation with positions kept as exact integer ratios. It uses only + - * / and
// floor, which IEEE 754 rounds the same on every engine, never Math.sin or the like (the B-081 discipline).
// The resampler has no anti-aliasing filter: the bank is 44.1 and 48 kHz drums, so the ratios stay near 1.

import type { SoundEvent } from './params.ts';
import type { Sample, SampleBank } from './voice.ts';

// root: the MIDI note a file was recorded at, so `note` transposes from it (B-087). A file's own root wins over its
// sound's; with neither, a sample is taken to be at C4 (60).
export type ManifestFile = { file: string; sha256: string; bytes: number; origin: string; root?: number };
export type ManifestSound = { name: string; licence: string; pack: string; gain?: number; root?: number; files: ManifestFile[] };
export type Manifest = {
  version: 1;
  // rendered: for a pack Creamymusic's own code made, what made it; its source and licenceUrl are then repository paths.
  packs: Record<string, { name: string; licence: string; source: string; licenceUrl: string; rendered?: string }>;
  sounds: ManifestSound[];
};

/**
 * What a player knows about a loaded bank: how many files each name has, its default gain, and the root note of
 * each file (by sampleKey) that is not at C4. A bank without `roots` plays every sample from C4.
 */
export type BankIndex = { counts: Record<string, number>; gains: Record<string, number>; roots?: Record<string, number> };

/** The note a sample is taken to be at when the manifest gives no root. */
export const DEFAULT_ROOT = 60;

const isRoot = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 127;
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
  // Null-prototype maps: a sound named "__proto__" is then an ordinary key, not a prototype to set (B-156).
  // A structured clone of them is a plain object again, but one whose "__proto__" is an own key, so readers stay
  // safe as long as they use Object.hasOwn (B-098) and never Object.assign onto a plain object.
  const index: BankIndex = { counts: Object.create(null), gains: Object.create(null), roots: Object.create(null) };
  const roots: Record<string, number> = index.roots!;
  const samples: SampleBank = Object.create(null);
  const failed: string[] = [];
  for (const [i, sound] of manifest.sounds.entries()) {
    const ok: Sample[] = [];
    const okRoots: number[] = [];
    let soundRoot = DEFAULT_ROOT;
    if (sound.root !== undefined) {
      if (isRoot(sound.root)) soundRoot = sound.root;
      else warn(`sound ${sound.name} has root ${JSON.stringify(sound.root)}, not a MIDI note 0..127; it plays from C4 (60)`);
    }
    for (const [j, f] of sound.files.entries()) {
      const data = bytes[i]?.[j];
      if (!data) {
        failed.push(f.file);
        warn(`sample ${f.file} is missing; skipped`);
      } else {
        try {
          ok.push(yield* resampleSteps(yield* readPcmWavSteps(data, chunk), rate, chunk));
          let root = soundRoot;
          if (f.root !== undefined) {
            if (isRoot(f.root)) root = f.root;
            else warn(`sample ${f.file} has root ${JSON.stringify(f.root)}, not a MIDI note 0..127; it plays from ${soundRoot}`);
          }
          okRoots.push(root);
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
    ok.forEach((s, j) => {
      samples[sampleKey(sound.name, j)] = s;
      if (okRoots[j] !== DEFAULT_ROOT) roots[sampleKey(sound.name, j)] = okRoots[j];
    });
  }
  return { index, samples, failed };
}

/**
 * Points an event whose sound is in the bank at its sample: "bd" is bd:0, "bd:3" the fourth file, wrapping
 * around, with the bank's gain unless the pattern set one. The engine transposes a sample's `note` from C4, so a
 * note on a file recorded at another root is shifted by the difference: note c3 on a C2 file plays it an octave
 * up (B-087). `freq` wins over `note`, as it does for synths: a positive freq becomes the note 12*log2(f/440)+69
 * before that shift, so freq 130.81 on any file plays C3 (B-162). Other events come back as they are.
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
  const key = sampleKey(name, ((n % count) + count) % count);
  const params = { ...event.params, s: key };
  if (params.freq !== undefined && Number.isFinite(params.freq) && params.freq > 0) {
    params.note = 12 * Math.log2(params.freq / 440) + 69;
  }
  const root = bank.roots && Object.hasOwn(bank.roots, key) ? bank.roots[key] : DEFAULT_ROOT;
  if (params.note !== undefined && root !== DEFAULT_ROOT) params.note = params.note + DEFAULT_ROOT - root;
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
