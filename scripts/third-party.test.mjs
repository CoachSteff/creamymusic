import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { render, thirdPartyRows } from './third-party.mjs';

const licences = fileURLToPath(new URL('./licences.mjs', import.meta.url));

const script = fileURLToPath(new URL('./third-party.mjs', import.meta.url));
const fixture = (name) => fileURLToPath(new URL(`./fixtures/${name}.json`, import.meta.url));
const lock = (name) => JSON.parse(readFileSync(fixture(name), 'utf8'));

function run(args, file = script) {
  try {
    return { code: 0, err: execFileSync('node', [file, ...args], { encoding: 'utf8', stdio: 'pipe' }) };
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
      lockfileVersion: 3,
      packages: {
        'node_modules/a': { version: '1.0.0', license: 'MPL-2.0', dev: true },
        'node_modules/x/node_modules/a': { version: '1.0.0', license: 'MPL-2.0' },
      },
    });
    expect(rows).toEqual([expect.objectContaining({ name: 'a', scope: 'runtime', ok: false })]);
  });

  it('fails, like npm run licences, on a GPL local file: package that is not a workspace', () => {
    expect(run([fixture('local-gpl')], licences).code).toBe(1);
    const text = render(lock('local-gpl'));
    expect(text).toContain('**FAIL**, 1 package(s) break the rule');
    expect(text).toContain('| widget | 1.0.0 | GPL-3.0-only |');
    expect(text).not.toContain('@fixture/app');
    const out = join(mkdtempSync(join(tmpdir(), 'third-party-')), 'third-party.md');
    expect(run(['--lock', fixture('local-gpl'), '--out', out]).code).toBe(1);
    expect(run(['--check', '--lock', fixture('local-gpl'), '--out', out]).code).toBe(1);
  });

  it('fails a failing workspace package too, since npm run licences checks it', () => {
    const l = lock('pass');
    l.packages['packages/app'].license = 'AGPL-3.0-only';
    expect(render(l)).toContain('| @fixture/app | 0.0.0 | AGPL-3.0-only |');
    expect(render(l)).toContain('**FAIL**');
  });

  it('rejects a lockfile without a "packages" map, as npm run licences does, and writes nothing', () => {
    expect(run([fixture('lockfile-v1')], licences).code).toBe(1);
    expect(() => render(lock('lockfile-v1'))).toThrow('needs lockfile version 2 or 3');
    const dir = mkdtempSync(join(tmpdir(), 'third-party-'));
    const r = run(['--lock', fixture('lockfile-v1'), '--out', join(dir, 'third-party.md')]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('needs lockfile version 2 or 3');
    expect(existsSync(join(dir, 'third-party.md'))).toBe(false);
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

  it('carries the design-system notice while that package is in the lockfile, and only then (B-240)', () => {
    expect(render(lock('pass'))).not.toContain('## Notices');
    const l = lock('pass');
    l.packages['node_modules/@coachsteff/designed-by-coachsteff'] = { version: '2.0.0', license: 'MIT' };
    const text = render(l);
    expect(text).toContain('| @coachsteff/designed-by-coachsteff | 2.0.0 | MIT |');
    expect(text.split('## Notices')[1]).toContain('Copyright (c) 2026 Steff Vanhaverbeke');
  });

  it('the committed docs/third-party.md matches package-lock.json and passes', () => {
    const { code, err } = run(['--check']);
    expect(err).toBe('');
    expect(code).toBe(0);
  });
});
