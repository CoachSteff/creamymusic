import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkLockfile, licenceAllowed, parseSpdx, scopeOf } from './licences.mjs';

const script = fileURLToPath(new URL('./licences.mjs', import.meta.url));
const fixture = (name) => fileURLToPath(new URL(`./fixtures/${name}.json`, import.meta.url));

function run(name) {
  try {
    return { code: 0, out: execFileSync('node', [script, fixture(name)], { encoding: 'utf8', stdio: 'pipe' }) };
  } catch (e) {
    return { code: e.status, out: e.stdout };
  }
}

describe('npm run licences on fixture lockfiles', () => {
  it('passes a lockfile that follows the rule', () => {
    const { code, out } = run('pass');
    expect(code).toBe(0);
    expect(out).toContain('ok-dev\t1.0.0\tMPL-2.0\tdev\tok');
    expect(out).toContain('@fixture/app\t0.0.0\tMIT\truntime\tok');
    expect(out).not.toContain('FAIL');
  });

  it.each([
    ['mpl-runtime', 'mpl-runtime\t1.0.0\tMPL-2.0\truntime\tFAIL'],
    ['gpl-dev', 'gpl-dev\t1.0.0\tGPL-3.0-only\tdev\tFAIL'],
    ['lgpl', 'lgpl\t1.0.0\tLGPL-2.1-or-later\tdev\tFAIL'],
    ['no-licence', 'no-licence\t1.0.0\tUNKNOWN\truntime\tFAIL'],
  ])('fails on %s', (name, line) => {
    const { code, out } = run(name);
    expect(code).toBe(1);
    expect(out).toContain(line);
  });
});

describe('licence rule', () => {
  it('parses OR, AND, parentheses and WITH', () => {
    expect(parseSpdx('(MIT OR Apache-2.0) AND BSD-3-Clause')).toEqual({
      op: 'AND',
      left: { op: 'OR', left: { id: 'MIT' }, right: { id: 'Apache-2.0' } },
      right: { id: 'BSD-3-Clause' },
    });
    expect(parseSpdx('GPL-2.0-only WITH Classpath-exception-2.0')).toEqual({ id: 'GPL-2.0-only' });
  });

  it('applies the runtime and dev allow-lists', () => {
    expect(licenceAllowed('BSD-2-Clause', 'runtime')).toBe(true);
    expect(licenceAllowed('0BSD', 'runtime')).toBe(true);
    expect(licenceAllowed('OFL-1.1', 'runtime')).toBe(true);
    expect(licenceAllowed('BlueOak-1.0.0', 'runtime')).toBe(false);
    expect(licenceAllowed('BlueOak-1.0.0', 'dev')).toBe(true);
    expect(licenceAllowed('MIT AND MPL-2.0', 'runtime')).toBe(false);
    expect(licenceAllowed('MIT OR MPL-2.0', 'runtime')).toBe(true);
    expect(licenceAllowed('AGPL-3.0-only', 'dev')).toBe(false);
    expect(licenceAllowed('GPL-2.0+', 'dev')).toBe(false);
    expect(licenceAllowed('UNLICENSED', 'dev')).toBe(false);
    expect(licenceAllowed('MIT OR', 'runtime')).toBe(false);
    expect(licenceAllowed(undefined, 'dev')).toBe(false);
  });

  it('takes the scope from the lockfile flags, not the name', () => {
    expect(scopeOf({ dev: true })).toBe('dev');
    expect(scopeOf({ dev: true, optional: true })).toBe('dev');
    expect(scopeOf({ devOptional: true })).toBe('runtime');
    expect(scopeOf({})).toBe('runtime');
    const rows = checkLockfile({
      packages: {
        'node_modules/eslint-like-dev-name': { version: '1.0.0', license: 'MPL-2.0' },
        'node_modules/react': { version: '1.0.0', license: 'MPL-2.0', dev: true },
      },
    });
    expect(rows.map((r) => [r.name, r.scope, r.ok])).toEqual([
      ['eslint-like-dev-name', 'runtime', false],
      ['react', 'dev', true],
    ]);
  });
});
