// The cream command. `cream render <file>` reads a pattern document (.json) or mini-notation (.mini, .txt),
// renders it with audio-engine's render() and writes a 16-bit stereo WAV. `cream mcp` serves the agent tools over
// the Model Context Protocol on stdio (mcp.ts).

import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { parseArgs } from 'node:util';
import { DEFAULT_CPS, DEFAULT_SAMPLE_RATE, encodeWav, render } from '@creamymusic/audio-engine';
import { assertDocument, type PatternDocument } from '@creamymusic/core';
import { parseDocument } from '@creamymusic/mini';
import { HeadlessHost, serve } from './mcp.ts';

export const USAGE = `Usage: cream render <file> [options]
       cream mcp [<file>] [--cps <n>]

  render               render a pattern to a WAV
  mcp                  serve the pattern tools to an agent over MCP on stdio, starting from <file> or silence

  <file>               a pattern document (.json) or mini-notation (.mini, .txt)
  -o, --out <path>     the WAV to write (required unless --json)
  --cycles <n>         whole cycles to render (default 4)
  --cps <n>            cycles per second (default ${DEFAULT_CPS})
  --sample-rate <n>    sample rate in Hz (default ${DEFAULT_SAMPLE_RATE})
  --seed <n>           engine seed for noise
  --json               print { renderMs, cycles, frames, sampleRate } to stdout
  -h, --help           show this help`;

export type Io = { stdout: (s: string) => void; stderr: (s: string) => void };

class UsageError extends Error {}

/** Reads `path` into a validated document; throws the validator's or parser's error as is. */
export function loadPattern(path: string): PatternDocument {
  const text = readFileSync(path, 'utf8');
  const ext = extname(path).toLowerCase();
  if (ext === '.json') {
    const data: unknown = JSON.parse(text);
    assertDocument(data);
    return data;
  }
  if (ext === '.mini' || ext === '.txt') return parseDocument(text);
  throw new UsageError(`unknown file type "${ext}": use .json for a pattern document, .mini or .txt for mini-notation`);
}

function number(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (value.trim() === '' || !Number.isFinite(n)) throw new UsageError(`--${name} must be a number, got "${value}"`);
  return n;
}

/** Runs the command line `argv` (without node and the script) and returns the exit code. */
export async function main(argv: string[], io: Io = { stdout: (s) => process.stdout.write(s), stderr: (s) => process.stderr.write(s) }): Promise<number> {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string', short: 'o' },
        cycles: { type: 'string' },
        cps: { type: 'string' },
        'sample-rate': { type: 'string' },
        seed: { type: 'string' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
      },
    });
    if (values.help) { io.stdout(`${USAGE}\n`); return 0; }
    const [command, file, ...rest] = positionals;
    if (command === 'mcp') {
      if (rest.length) throw new UsageError(`unexpected argument "${rest[0]}"`);
      for (const k of ['out', 'cycles', 'sample-rate', 'seed', 'json'] as const) {
        if (values[k] !== undefined) throw new UsageError(`--${k} does not apply to cream mcp`);
      }
      const cps = number('cps', values.cps, DEFAULT_CPS);
      if (!(cps > 0)) throw new UsageError(`--cps must be above 0, got ${cps}`);
      await serve(new HeadlessHost(file ? loadPattern(file) : undefined, cps));
      return 0;
    }
    if (command !== 'render') throw new UsageError(command ? `unknown command "${command}"` : 'missing command');
    if (!file) throw new UsageError('missing <file>');
    if (rest.length) throw new UsageError(`unexpected argument "${rest[0]}"`);
    if (!values.out && !values.json) throw new UsageError('missing -o <path> (or pass --json)');

    const spec = {
      cycles: number('cycles', values.cycles, 4),
      cps: number('cps', values.cps, DEFAULT_CPS),
      sampleRate: number('sample-rate', values['sample-rate'], DEFAULT_SAMPLE_RATE),
      seed: values.seed === undefined ? undefined : number('seed', values.seed, 0),
    };
    let result;
    try {
      result = await render(loadPattern(file), spec);
    } catch (e) {
      if (e instanceof RangeError) throw new UsageError(e.message);
      throw e;
    }
    if (values.out) writeFileSync(values.out, encodeWav(result.channels, result.sampleRate));
    const { renderMs, cycles, frames, sampleRate } = result;
    if (values.json) io.stdout(`${JSON.stringify({ renderMs, cycles, frames, sampleRate })}\n`);
    return 0;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const usage = e instanceof UsageError || (e as { code?: string }).code?.startsWith('ERR_PARSE_ARGS');
    io.stderr(`cream: ${message}\n`);
    if (usage) io.stderr(`\n${USAGE}\n`);
    return usage ? 2 : 1;
  }
}
