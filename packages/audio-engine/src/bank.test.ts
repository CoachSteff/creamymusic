import { describe, expect, it } from 'vitest';
import { bankVoice, decodeBank, decodeSteps, readPcmWav, resample, sampleHash, sampleHashSteps, type Manifest } from './bank.ts';
import { sampleList } from './sample-list.ts';

/** A WAV built byte by byte: RIFF header, an optional extra chunk, fmt, then data with `values` interleaved. */
function wav(values: number[], opts: { channels?: number; rate?: number; format?: number; bits?: number; extra?: boolean } = {}) {
  const { channels = 2, rate = 44100, format = 1, bits = 16, extra = false } = opts;
  const parts: number[] = [];
  const u16 = (n: number) => parts.push(n & 0xff, (n >> 8) & 0xff);
  const u32 = (n: number) => { u16(n & 0xffff); u16(n >>> 16); };
  const tag = (s: string) => { for (const c of s) parts.push(c.charCodeAt(0)); };
  tag('RIFF'); u32(0); tag('WAVE');
  if (extra) { tag('junk'); u32(3); parts.push(1, 2, 3, 0); } // odd size: padded to even
  tag('fmt '); u32(16); u16(format); u16(channels); u32(rate); u32(rate * channels * 2); u16(channels * 2); u16(bits);
  tag('data'); u32(values.length * 2);
  for (const v of values) u16(v & 0xffff);
  const bytes = new Uint8Array(parts);
  new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
  return bytes;
}

describe('readPcmWav', () => {
  it('reads every value as int16 / 32768, exactly, skipping other chunks', () => {
    const s = readPcmWav(wav([0, 1, -1, 32767, -32768, 16384, -16384, 12345], { extra: true }));
    expect(s.sampleRate).toBe(44100);
    expect(Array.from(s.channels[0])).toEqual([0, -1 / 32768, -32768 / 32768, -16384 / 32768]);
    expect(Array.from(s.channels[1])).toEqual([1 / 32768, 32767 / 32768, 16384 / 32768, 12345 / 32768]);
  });

  it('reads mono as one channel', () => {
    const s = readPcmWav(wav([100, -200, 300], { channels: 1, rate: 48000 }));
    expect(s.channels).toHaveLength(1);
    expect(s.sampleRate).toBe(48000);
    expect(Array.from(s.channels[0])).toEqual([100 / 32768, -200 / 32768, 300 / 32768]);
  });

  it('refuses a truncated header, a wrong format and a truncated data chunk', () => {
    const good = wav([1, 2, 3, 4]);
    expect(() => readPcmWav(good.slice(0, 10))).toThrow(/RIFF\/WAVE/);
    expect(() => readPcmWav(good.slice(0, 28))).toThrow(/runs past the end/);
    expect(() => readPcmWav(good.slice(0, 12))).toThrow(/no fmt chunk/);
    expect(() => readPcmWav(good.slice(0, good.length - 2))).toThrow(/"data" chunk runs past/);
    expect(() => readPcmWav(wav([1, 2], { format: 3 }))).toThrow(/only 16-bit PCM/);
    expect(() => readPcmWav(wav([1, 2], { bits: 24 }))).toThrow(/only 16-bit PCM/);
    expect(() => readPcmWav(new TextEncoder().encode('not a wav file at all'))).toThrow(/RIFF\/WAVE/);
  });
});

describe('resample', () => {
  const ramp = { channels: [Float32Array.from({ length: 441 }, (_, i) => i / 1000)], sampleRate: 44100 };

  it('copies at the same rate', () => {
    const out = resample(ramp, 44100);
    expect(Array.from(out.channels[0])).toEqual(Array.from(ramp.channels[0]));
    expect(out.channels[0]).not.toBe(ramp.channels[0]);
  });

  it('keeps the duration and follows a straight line between the end points', () => {
    const out = resample(ramp, 48000);
    expect(out.sampleRate).toBe(48000);
    expect(out.channels[0].length).toBe(Math.floor((440 * 48000) / 44100) + 1);
    for (let i = 2; i < out.channels[0].length - 2; i++) expect(out.channels[0][i]).toBeCloseTo((i * 44100) / 48000 / 1000, 6);
    expect(out.channels[0][out.channels[0].length - 1]).toBeLessThanOrEqual(ramp.channels[0][440]);
  });

  it('gives the same bits every time (the hash is pinned)', () => {
    const tone = { channels: [Float32Array.from({ length: 1000 }, (_, i) => ((i * 7919) % 2001) / 1000 - 1)], sampleRate: 44100 };
    const a = sampleHash(resample(tone, 48000));
    expect(sampleHash(resample(tone, 48000))).toBe(a);
    expect(a).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('decodeBank', () => {
  const manifest = {
    version: 1,
    packs: {},
    sounds: [
      { name: 'bd', licence: 'CC0-1.0', pack: 'x', gain: 2, files: [{ file: 'bd/a.wav' }, { file: 'bd/b.wav' }, { file: 'bd/c.wav' }] },
      { name: 'sd', licence: 'CC0-1.0', pack: 'x', files: [{ file: 'sd/a.wav' }] },
    ],
  } as unknown as Manifest;

  it('skips a missing, truncated or wrong-format file with a warning and keeps the rest', () => {
    const warnings: string[] = [];
    const bad = wav([1, 2], { format: 3 });
    const loaded = decodeBank(manifest, [[wav([1, 2, 3, 4]), wav([1, 2]).slice(0, 20), bad], [undefined]], 44100, (m) => warnings.push(m));
    expect(loaded.failed).toEqual(['bd/b.wav', 'bd/c.wav', 'sd/a.wav']);
    expect(warnings).toHaveLength(3);
    expect(warnings[0]).toMatch(/bd\/b\.wav could not be decoded/);
    expect(warnings[2]).toMatch(/sd\/a\.wav is missing/);
    expect(loaded.index).toEqual({ counts: { bd: 1 }, gains: { bd: 2 }, roots: {} });
    expect(Object.keys(loaded.samples)).toEqual(['bd:0']);
  });

  it('decodeSteps pauses once per file and ends with the bank decodeBank makes (B-132)', () => {
    const bytes = [[wav([1, 2, 3, 4]), undefined, wav([5, 6, 7])], [wav([8, 9])]];
    const steps = decodeSteps(manifest, bytes, 48000);
    let pauses = 0;
    let step = steps.next();
    for (; !step.done; step = steps.next()) pauses++;
    expect(pauses).toBe(4);
    expect(step.value).toEqual(decodeBank(manifest, bytes, 48000));
    expect(Object.keys(step.value.samples)).toEqual(['bd:0', 'bd:1', 'sd:0']);
  });

  it('decodes and hashes the same numbers in pieces as in one go, pausing inside a file (B-132)', () => {
    const long = Array.from({ length: 50 }, (_, i) => (i * 997) % 4000 - 2000);
    const bytes = [[wav(long), undefined, wav([5, 6, 7])], [wav(long.slice(7))]];
    const steps = decodeSteps(manifest, bytes, 48000, () => {}, 8);
    let pauses = 0;
    let step = steps.next();
    for (; !step.done; step = steps.next()) pauses++;
    expect(pauses).toBeGreaterThan(10);
    const whole = decodeBank(manifest, bytes, 48000);
    expect(step.value).toEqual(whole);
    for (const s of Object.values(whole.samples)) {
      const hash = sampleHashSteps(s, 3);
      let h = hash.next();
      while (!h.done) h = hash.next();
      expect(h.value).toBe(sampleHash(s));
    }
  });
});

describe('decodeBank roots (B-087)', () => {
  const sound = (root: unknown, files: unknown[]) => ({ name: 'b', licence: 'CC0-1.0', pack: 'x', root, files });
  const load = (sounds: unknown[]) => {
    const warnings: string[] = [];
    const m = { version: 1, packs: {}, sounds } as unknown as Manifest;
    const loaded = decodeBank(m, m.sounds.map((s) => s.files.map(() => wav([1, 2, 3]))), 48000, (w) => warnings.push(w));
    return { roots: loaded.index.roots, warnings };
  };

  it('takes C4 (60) when neither the file nor its sound gives a root, and lists no root for it', () => {
    expect(load([sound(undefined, [{ file: 'b/a.wav' }])])).toEqual({ roots: {}, warnings: [] });
  });

  it("takes a file's root over its sound's, and the sound's for files without one", () => {
    const { roots, warnings } = load([sound(40, [{ file: 'b/a.wav', root: 36 }, { file: 'b/b.wav' }, { file: 'b/c.wav', root: 60 }])]);
    expect(roots).toEqual({ 'b:0': 36, 'b:1': 40 });
    expect(warnings).toEqual([]);
  });

  it('warns about a root that is not a whole MIDI note 0..127 and falls back', () => {
    for (const bad of [128, -1, 36.5, '36', null, Number.NaN]) {
      const file = load([sound(undefined, [{ file: 'b/a.wav', root: bad }])]);
      expect(file.roots, String(bad)).toEqual({});
      expect(file.warnings, String(bad)).toEqual([expect.stringMatching(/b\/a\.wav has root .*not a MIDI note 0\.\.127; it plays from 60/)]);
      const snd = load([sound(bad, [{ file: 'b/a.wav' }, { file: 'b/b.wav', root: 48 }])]);
      expect(snd.roots, String(bad)).toEqual({ 'b:1': 48 });
      expect(snd.warnings, String(bad)).toEqual([expect.stringMatching(/sound b has root .*it plays from C4 \(60\)/)]);
    }
  });

  it('keeps each root with its file when an earlier file is skipped', () => {
    const m = { version: 1, packs: {}, sounds: [sound(undefined, [{ file: 'b/a.wav', root: 36 }, { file: 'b/b.wav', root: 48 }])] } as unknown as Manifest;
    expect(decodeBank(m, [[undefined, wav([1, 2])]], 48000).index.roots).toEqual({ 'b:0': 48 });
  });
});

describe('bankVoice', () => {
  const bank = { counts: { bd: 2 }, gains: { bd: 2 } };
  it('points bank names at their samples, wrapping, and leaves other sounds alone', () => {
    const ev = (s?: string, gain?: number) => ({ time: 0, duration: 1, params: { s, gain } });
    expect(bankVoice(ev('bd'), bank).params).toMatchObject({ s: 'bd:0', gain: 2 });
    expect(bankVoice(ev('bd:3', 0.5), bank).params).toMatchObject({ s: 'bd:1', gain: 0.5 });
    expect(bankVoice(ev('bd:-1'), bank).params.s).toBe('bd:1');
    expect(bankVoice(ev('sine'), bank).params.s).toBe('sine');
    expect(bankVoice(ev(undefined), bank).params.s).toBeUndefined();
  });

  it("shifts a sample's note by its root, so the engine's C4-relative transpose lands on the note (B-087)", () => {
    const roots = { counts: { b: 2, c: 1 }, gains: {}, roots: { 'b:0': 36 } };
    const ev = (s: string, note?: number) => ({ time: 0, duration: 1, params: { s, note } });
    expect(bankVoice(ev('b', 48), roots).params).toMatchObject({ s: 'b:0', note: 72 }); // c3 on C2: an octave up
    expect(bankVoice(ev('b', 36.5), roots).params.note).toBe(60.5);
    expect(bankVoice(ev('b:1', 48), roots).params.note).toBe(48); // no root: C4, unchanged
    expect(bankVoice(ev('c', 48), roots).params.note).toBe(48);
    expect(bankVoice(ev('b'), roots).params.note).toBeUndefined(); // no note: plays as recorded
    expect(bankVoice(ev('b', 48), bank).params.note).toBe(48); // a bank without roots
  });

  it('turns freq into a note before the root shift, and freq wins over note (B-162)', () => {
    const roots = { counts: { b: 2 }, gains: {}, roots: { 'b:0': 36 } };
    const ev = (params: Record<string, number>) => ({ time: 0, duration: 1, params: { s: 'b', ...params } });
    expect(bankVoice(ev({ freq: 440 }), roots).params.note).toBeCloseTo(69 + 24, 9); // A4 on a C2 file
    expect(bankVoice({ ...ev({ freq: 440 }), params: { s: 'b:1', freq: 440 } }, roots).params.note).toBeCloseTo(69, 9);
    expect(bankVoice(ev({ freq: 220, note: 60 }), roots).params.note).toBeCloseTo(57 + 24, 9);
    for (const freq of [0, -100, NaN, Infinity]) {
      expect(bankVoice(ev({ freq, note: 48 }), roots).params.note, String(freq)).toBe(72); // unusable freq: note stays
    }
  });

  it('finds only names the bank itself holds, so Object.prototype members stay as they are (B-098)', () => {
    for (const s of ['constructor', 'valueOf', '__proto__', 'toString', 'hasOwnProperty']) {
      for (const b of [{ counts: {}, gains: {} }, bank]) {
        expect(bankVoice({ time: 0, duration: 1, params: { s } }, b).params).toEqual({ s });
      }
    }
  });
});

describe('sound names that are Object.prototype members (B-156)', () => {
  const names = ['__proto__', 'constructor', 'toString'];
  const manifest = {
    version: 1,
    packs: {},
    sounds: names.map((name, i) => ({ name, licence: 'CC0-1.0', pack: 'x', gain: i + 2, root: 36 + i, files: [{ file: `${i}.wav` }] })),
  } as unknown as Manifest;
  const load = () => decodeBank(manifest, names.map(() => [wav([1, 2, 3, 4])]), 48000);

  it('stores each as an ordinary own key and changes no prototype', () => {
    const { index, samples } = load();
    for (const o of [index.counts, index.gains, index.roots!, samples]) {
      const proto = Object.getPrototypeOf(o);
      expect(proto === null || proto === Object.prototype).toBe(true);
    }
    names.forEach((name, i) => {
      expect(Object.hasOwn(index.counts, name), name).toBe(true);
      expect(index.counts[name]).toBe(1);
      expect(Object.hasOwn(index.gains, name), name).toBe(true);
      expect(index.gains[name]).toBe(i + 2);
      expect(index.roots![`${name}:0`]).toBe(36 + i);
      expect(Object.hasOwn(samples, `${name}:0`)).toBe(true);
    });
    expect(Object.keys(index.counts)).toEqual(names);
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });

  it('plays and lists them, also after the structured clone a decode Worker sends', () => {
    const loaded = load();
    for (const { index } of [loaded, structuredClone(loaded)]) {
      expect(sampleList(index).map((e) => [e.name, e.variants, (e.root as { midi: number }).midi])).toEqual(
        names.map((name, i) => [name, 1, 36 + i]));
      names.forEach((name, i) => {
        const p = bankVoice({ time: 0, duration: 1, params: { s: name, note: 60 } }, index).params;
        expect(p).toEqual({ s: `${name}:0`, note: 60 + 24 - i, gain: i + 2 });
      });
    }
  });
});
