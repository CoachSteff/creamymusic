import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { decodeWav } from '@creamymusic/audio-engine';
import { MAX_CPS, MIN_CPS } from '@creamymusic/core';
import { main } from '../src/main.ts';

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url).pathname;
const cli = new URL('../src/cli.ts', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'cream-cli-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Runs main() in-process and captures what it prints. */
async function run(...argv: string[]) {
  let stdout = '';
  let stderr = '';
  const code = await main(argv, { stdout: (s) => { stdout += s; }, stderr: (s) => { stderr += s; } });
  return { code, stdout, stderr };
}

function stats(channels: Float32Array[]) {
  let sum = 0;
  let peak = 0;
  let n = 0;
  for (const ch of channels) {
    for (const s of ch) { sum += s * s; peak = Math.max(peak, Math.abs(s)); n++; }
  }
  return { rmsDb: 10 * Math.log10(sum / n), peak };
}

describe('cream render', () => {
  for (const name of ['groove.mini', 'euclid.json']) {
    it(`renders 4 cycles of ${name} at the default 0.5 cps`, async () => {
      const out = join(dir, `${name}.wav`);
      const { code, stderr } = await run('render', fixture(name), '--cycles', '4', '-o', out);
      expect(stderr).toBe('');
      expect(code).toBe(0);
      const wav = decodeWav(readFileSync(out));
      expect(wav.sampleRate).toBe(44100);
      expect(wav.channels).toHaveLength(2);
      expect(wav.channels[0].length).toBe((4 / 0.5) * 44100);
      const { rmsDb, peak } = stats(wav.channels);
      expect(rmsDb).toBeGreaterThan(-40);
      expect(peak).toBeLessThan(1);
    });
  }

  it('overlapping voices do not clip: 8 cycles of "c3 [e3 g3] <a3 b3> ~" peak below 1 (B-081)', async () => {
    const out = join(dir, 'overlap.wav');
    const { code } = await run('render', fixture('overlap.mini'), '--cycles', '8', '-o', out);
    expect(code).toBe(0);
    const wav = decodeWav(readFileSync(out));
    expect(wav.channels[0].length).toBe((8 / 0.5) * 44100);
    expect(stats(wav.channels).peak).toBeLessThan(1); // 1.06 before the master soft clipper, so 16-bit clipped
  });

  it('renders s("constructor") and other Object.prototype names as silence with the default bank (B-098)', async () => {
    for (const s of ['constructor', 'valueOf', '__proto__', 'toString', 'hasOwnProperty']) {
      const src = join(dir, `${s}.mini`);
      const out = join(dir, `${s}.wav`);
      writeFileSync(src, s);
      const { code, stderr } = await run('render', src, '--cycles', '1', '-o', out);
      expect(stderr).toBe('');
      expect(code).toBe(0);
      expect(stats(decodeWav(readFileSync(out)).channels).peak).toBe(0);
    }
  });

  it('--cps and --sample-rate change the length', async () => {
    const cases: [string[], number][] = [
      [['--cps', '1'], 4 * 44100],
      [['--cps', '2', '--cycles', '3'], 1.5 * 44100],
      [['--sample-rate', '48000'], 8 * 48000],
      [['--cps', '0.75', '--sample-rate', '22050'], Math.round((4 / 0.75) * 22050)],
    ];
    for (const [args, frames] of cases) {
      const out = join(dir, `len-${args.join('')}.wav`);
      const { code } = await run('render', fixture('groove.mini'), '--cycles', '4', ...args, '-o', out);
      expect(code).toBe(0);
      const wav = decodeWav(readFileSync(out));
      expect(wav.channels[0].length).toBe(frames);
      if (args.includes('--sample-rate')) expect(wav.sampleRate).toBe(Number(args[args.indexOf('--sample-rate') + 1]));
    }
  });

  it('--json prints renderMs, cycles, frames and sampleRate', async () => {
    const { code, stdout } = await run('render', fixture('groove.mini'), '--cycles', '2', '--json');
    expect(code).toBe(0);
    const json = JSON.parse(stdout);
    expect(Object.keys(json).sort()).toEqual(['cycles', 'frames', 'renderMs', 'sampleRate']);
    expect(json).toMatchObject({ cycles: 2, frames: 4 * 44100, sampleRate: 44100 });
    expect(json.renderMs).toBeGreaterThan(0);
  });

  it('rejects an invalid document with the validator message and writes no file', async () => {
    const out = join(dir, 'bad-json.wav');
    const { code, stderr } = await run('render', fixture('invalid.json'), '-o', out);
    expect(code).toBe(1);
    expect(stderr).toContain("node x, field rotation: must have required property 'rotation'");
    expect(existsSync(out)).toBe(false);
  });

  it('rejects broken mini-notation with the parser message and writes no file', async () => {
    const out = join(dir, 'bad-mini.wav');
    const { code, stderr } = await run('render', fixture('invalid.mini'), '-o', out);
    expect(code).toBe(1);
    expect(stderr).toContain('expected "]" to close the "[" at line 1, column 4');
    expect(existsSync(out)).toBe(false);
  });

  it('rejects bad options with usage and exit code 2', async () => {
    for (const args of [['--cycles', '0'], ['--cps', 'fast'], ['--frobnicate'], []]) {
      const out = join(dir, 'bad-opt.wav');
      const { code, stderr } = await run('render', fixture('groove.mini'), ...args, ...(args.length ? ['-o', out] : []));
      expect(code).toBe(2);
      expect(stderr).toContain('Usage: cream render');
      expect(existsSync(out)).toBe(false);
    }
    expect((await run('render', fixture('groove.yaml'), '-o', join(dir, 'x.wav'))).code).toBe(1);
  });

  it('accepts --cps at MIN_CPS and MAX_CPS and refuses it just outside, for render and mcp (B-134)', async () => {
    for (const cps of [MIN_CPS, MAX_CPS]) {
      const { code, stdout, stderr } = await run('render', fixture('groove.mini'), '--cycles', '1', '--sample-rate', '3000', '--cps', String(cps), '--json');
      expect(stderr).toBe('');
      expect(code).toBe(0);
      expect(JSON.parse(stdout).frames).toBe(Math.round(3000 / cps));
    }
    for (const cps of [String(MIN_CPS - 0.001), String(MAX_CPS + 0.001), '0', '-1']) {
      for (const argv of [['render', fixture('groove.mini'), '--json'], ['mcp']]) {
        const { code, stderr } = await run(...argv, `--cps=${cps}`);
        expect(code).toBe(2);
        expect(stderr).toContain(`cream: --cps must be from ${MIN_CPS} to ${MAX_CPS}, got ${cps}`);
        expect(stderr).toContain('Usage: cream');
      }
    }
  });

  it('reads a negative number after a numeric option the same as --option=value (B-137)', async () => {
    const forms = async (argv: string[], option: string, value: string) => {
      const spaced = await run(...argv, option, value);
      const joined = await run(...argv, `${option}=${value}`);
      expect(spaced.stderr).toBe(joined.stderr);
      expect(spaced.code).toBe(joined.code);
      return spaced;
    };
    const render = ['render', fixture('groove.mini'), '--json'];
    for (const argv of [render, ['mcp']]) {
      const { code, stderr } = await forms(argv, '--cps', '-1');
      expect(code).toBe(2);
      expect(stderr).toContain(`cream: --cps must be from ${MIN_CPS} to ${MAX_CPS}, got -1`);
    }
    for (const option of ['--cycles', '--sample-rate']) {
      const { code, stderr } = await forms(render, option, '-1');
      expect(code).toBe(2);
      expect(stderr).toContain('got -1');
      expect(stderr).toContain('Usage: cream');
    }
    expect((await forms(render, '--cps', '-.5')).code).toBe(2);
    // A negative seed is a valid seed: both forms render.
    const seeded = await forms([...render, '--cycles', '1'], '--seed', '-1');
    expect(seeded.stderr).toBe('');
    expect(seeded.code).toBe(0);

    // -o and an option after a numeric value still read as options.
    const out = join(dir, 'neg-then-out.wav');
    expect((await run('render', fixture('groove.mini'), '--cps', '1', '-o', out)).code).toBe(0);
    expect(existsSync(out)).toBe(true);
    const missing = await run('render', fixture('groove.mini'), '--cps', '-o', join(dir, 'never.wav'));
    expect(missing.code).toBe(2);
    expect(missing.stderr).toContain("'--cps'");
  });

  it('runs as a real process: exits non-zero on invalid input, writes a WAV on valid input', () => {
    const bad = join(dir, 'proc-bad.wav');
    const failed = spawnSync(process.execPath, [cli, 'render', fixture('invalid.json'), '-o', bad], { encoding: 'utf8' });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('Invalid pattern document');
    expect(existsSync(bad)).toBe(false);

    const good = join(dir, 'proc-good.wav');
    const ok = spawnSync(process.execPath, [cli, 'render', fixture('groove.mini'), '--cycles', '4', '-o', good, '--json'], { encoding: 'utf8' });
    expect(ok.stderr).toBe('');
    expect(ok.status).toBe(0);
    expect(JSON.parse(ok.stdout).frames).toBe(8 * 44100);
    expect(decodeWav(readFileSync(good)).channels[0].length).toBe(8 * 44100);
  });
});
