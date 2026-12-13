import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decodeWav, type Manifest } from '@creamymusic/audio-engine';
import { main } from '../src/main.ts';
import { DEFAULT_SAMPLES, loadBankDir } from '../src/samples.ts';

// B-117: headless renders play the studio's CC0 bank, decoded by audio-engine's shared path.

const dir = mkdtempSync(join(tmpdir(), 'cream-samples-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const manifest = JSON.parse(readFileSync(join(DEFAULT_SAMPLES, 'manifest.json'), 'utf8')) as Manifest;

async function run(...argv: string[]) {
  let stderr = '';
  const code = await main(argv, { stdout: () => {}, stderr: (s) => { stderr += s; } });
  return { code, stderr };
}

const rmsDb = (channels: Float32Array[]) => {
  let sum = 0;
  let n = 0;
  for (const ch of channels) for (const s of ch) { sum += s * s; n++; }
  return 10 * Math.log10(sum / n);
};

describe('the headless sample bank', () => {
  it('loads every file the manifest lists, with none failing', () => {
    const warnings: string[] = [];
    const bank = loadBankDir(DEFAULT_SAMPLES, 44100, (m) => warnings.push(m));
    expect(warnings).toEqual([]);
    expect(bank.failed).toEqual([]);
    expect(bank.index.counts).toEqual(Object.fromEntries(manifest.sounds.map((s) => [s.name, s.files.length])));
    for (const s of Object.values(bank.samples)) expect(s.sampleRate).toBe(44100);
  });

  it('cream render plays "bd sd" from the default bank above -40 dBFS', async () => {
    writeFileSync(join(dir, 'drums.mini'), 'bd sd');
    const out = join(dir, 'drums.wav');
    const { code, stderr } = await run('render', join(dir, 'drums.mini'), '-o', out);
    expect(stderr).toBe('');
    expect(code).toBe(0);
    expect(rmsDb(decodeWav(readFileSync(out)).channels)).toBeGreaterThan(-40);

    // Without a bank the same pattern is silence: the level comes from the samples.
    const empty = join(dir, 'empty');
    mkdirSync(empty);
    writeFileSync(join(empty, 'manifest.json'), JSON.stringify({ version: 1, packs: {}, sounds: [] }));
    const silent = join(dir, 'silent.wav');
    expect((await run('render', join(dir, 'drums.mini'), '-o', silent, '--samples', empty)).code).toBe(0);
    expect(decodeWav(readFileSync(silent)).channels[0].every((s) => s === 0)).toBe(true);
  }, 30_000);

  it('--samples skips a missing, truncated or wrong-format file with a warning, and the render still runs', async () => {
    const bank = join(dir, 'bank');
    mkdirSync(join(bank, 'bd'), { recursive: true });
    const good = manifest.sounds.find((s) => s.name === 'bd')!.files[0].file;
    copyFileSync(join(DEFAULT_SAMPLES, good), join(bank, 'bd/good.wav'));
    const header = readFileSync(join(DEFAULT_SAMPLES, good));
    writeFileSync(join(bank, 'bd/truncated.wav'), header.subarray(0, 30));
    const float = Buffer.from(header.subarray(0, 4096));
    float.writeUInt16LE(3, 20); // fmt: IEEE float, not PCM
    writeFileSync(join(bank, 'bd/float.wav'), float);
    const files = ['good.wav', 'truncated.wav', 'float.wav', 'missing.wav'].map((f) => ({ file: `bd/${f}`, sha256: '', bytes: 0, origin: '' }));
    writeFileSync(join(bank, 'manifest.json'), JSON.stringify({ version: 1, packs: {}, sounds: [{ name: 'bd', licence: 'CC0-1.0', pack: 'x', files }] }));

    const out = join(dir, 'partial.wav');
    const { code, stderr } = await run('render', join(dir, 'drums.mini'), '-o', out, '--samples', bank);
    expect(code).toBe(0);
    expect(stderr).toContain('warning: sample bd/truncated.wav could not be decoded');
    expect(stderr).toContain('warning: sample bd/float.wav could not be decoded (only 16-bit PCM');
    expect(stderr).toContain('warning: sample bd/missing.wav is missing; skipped');
    expect(stderr).not.toContain('good.wav');
    expect(rmsDb(decodeWav(readFileSync(out)).channels)).toBeGreaterThan(-40);
  }, 30_000);

  it('--samples pointing at a folder without a manifest is a usage error', async () => {
    const { code, stderr } = await run('render', join(dir, 'drums.mini'), '-o', join(dir, 'x.wav'), '--samples', join(dir, 'nowhere'));
    expect(code).toBe(2);
    expect(stderr).toContain('could not read the sample manifest');
  });
});
