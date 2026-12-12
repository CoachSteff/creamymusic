// Runs the harness for real (Node and headless Chromium, 3 runs per workload instead of 30, --force so a loaded
// machine still writes a judged file) and validates the fresh results against bench/results.schema.json.

import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import Ajv from 'ajv';
import { afterAll, describe, expect, it } from 'vitest';

const root = new URL('..', import.meta.url).pathname;
const schema = JSON.parse(readFileSync(join(root, 'bench/results.schema.json'), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(schema);
const dir = mkdtempSync(join(tmpdir(), 'creamymusic-bench-'));
let results;
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('bench/run.mjs', () => {
  it('writes a fresh results file of the documented shape', async () => {
    const out = join(dir, 'results.json');
    // Exit 1 (a target missed) is a measurement, not a harness fault; anything else rejects.
    const run = await promisify(execFile)(process.execPath, [join(root, 'bench/run.mjs'), '--runs', '3', '--force', '--out', out])
      .catch((e) => { if (e.code === 1) return e; throw e; });
    expect(run.stdout).toMatch(/load average \(1 min\) \d+\.\d\d on \d+ CPUs/);
    results = JSON.parse(readFileSync(out, 'utf8'));
    expect(validate(results), JSON.stringify(validate.errors)).toBe(true);
    expect(results.metrics.map((m) => m.name)).toEqual(['node', 'chromium'].flatMap((r) =>
      ['parse.corpus', 'parse.document', 'scheduler.tick', 'render+analysis'].map((w) => `${r}.${w}`)));
    expect(results.metrics.map((m) => m.target)).toEqual([15, 15, 5, 200, 15, 15, 5, 200]);
    for (const m of results.metrics) {
      expect(m.pass).toBe(m.p95 < m.target); // forced, so every metric is judged
      expect(m.p50).toBeLessThanOrEqual(m.p95);
    }
    expect(results.reliable).toBe(results.loadAverage <= results.cpus);
  }, 120_000);

  it('rejects results that drift from that shape', () => {
    const broken = (change) => { const copy = structuredClone(results); change(copy); return validate(copy); };
    expect(broken(() => {})).toBe(true);
    expect(broken((r) => { delete r.loadAverage; })).toBe(false);
    expect(broken((r) => { r.metrics[0].pass = 'yes'; })).toBe(false);
    expect(broken((r) => { delete r.metrics[2].p95; })).toBe(false);
    expect(broken((r) => { r.metrics = r.metrics.slice(0, 4); })).toBe(false); // the Chromium half is missing
  });
});
