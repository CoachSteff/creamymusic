import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { render, thirdPartyRows } from './third-party.mjs';

const script = fileURLToPath(new URL('./third-party.mjs', import.meta.url));
const fixture = (name) => fileURLToPath(new URL(`./fixtures/${name}.json`, import.meta.url));
const lock = (name) => JSON.parse(readFileSync(fixture(name), 'utf8'));

function run(args) {
  try {
    return { code: 0, err: execFileSync('node', [script, ...args], { encoding: 'utf8', stdio: 'pipe' }) };
  } catch (e) {
    return { code: e.status, err: e.stderr };
  }
}

describe('docs/third-party.md (B-032)', () => {
  it('lists third-party packages by scope with their licence, and leaves out the workspace packages', () => {
    const text = render(lock('pass'));
    expect(text).toContain('- Result: pass, every package follows the rule.');
    const [runtime, dev] = text.split('## Build-time dependencies');
    expect(runtime).toContain('| ok-runtime | 1.0.0 | MIT |');
    expect(runtime).toContain('| font | 1.0.0 | OFL-1.1 |');
    expect(runtime).toContain('| either | 1.0.0 | (MIT OR GPL-3.0-or-later) |');
    expect(dev).toContain('| ok-dev | 1.0.0 | MPL-2.0 |');
    expect(dev).toContain('| nested | 2.0.0 | CC-BY-4.0 |');
    expect(text).not.toContain('@fixture/app');
    expect(text).toContain('Runtime (ships to users; MIT, ISC, BSD, Apache-2.0 or OFL allowed): 4 packages.');
  });

  it('marks a failing audit and names the package', () => {
    const text = render(lock('gpl-dev'));
    expect(text).toContain('**FAIL**, 1 package(s) break the rule');
    expect(text).toMatch(/### Failing\n\n\| Package \| Version \| Licence \|\n\| --- \| --- \| --- \|\n\| gpl-dev \| 1\.0\.0 \| GPL-3\.0-only \|/);
  });

  it('keeps one row per release, runtime if any copy ships, failing if any copy fails', () => {
    const rows = thirdPartyRows({
      packages: {
        'node_modules/a': { version: '1.0.0', license: 'MPL-2.0', dev: true },
        'node_modules/x/node_modules/a': { version: '1.0.0', license: 'MPL-2.0' },
      },
    });
    expect(rows).toEqual([expect.objectContaining({ name: 'a', scope: 'runtime', ok: false })]);
  });

  it('writes the report, and --check fails until it is current', () => {
    const out = join(mkdtempSync(join(tmpdir(), 'third-party-')), 'third-party.md');
    expect(run(['--check', '--lock', fixture('pass'), '--out', out]).code).toBe(1);
    expect(run(['--lock', fixture('pass'), '--out', out]).code).toBe(0);
    expect(readFileSync(out, 'utf8')).toBe(render(lock('pass')));
    expect(run(['--check', '--lock', fixture('pass'), '--out', out]).code).toBe(0);
    writeFileSync(out, 'stale');
    expect(run(['--check', '--lock', fixture('pass'), '--out', out]).err).toContain('out of date');
    expect(run(['--lock', fixture('gpl-dev'), '--out', out]).code).toBe(1);
  });

  it('the committed docs/third-party.md matches package-lock.json and passes', () => {
    const { code, err } = run(['--check']);
    expect(err).toBe('');
    expect(code).toBe(0);
  });
});
