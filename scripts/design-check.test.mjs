import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkgDir = join(dirname(createRequire(join(root, 'packages/ui-studio/package.json')).resolve('@coachsteff/designed-by-coachsteff/tokens/variables.css')), '..');

// A copy of the check in a scratch repo whose packages/ui-studio pins `pin`, with the real package installed.
function scratch(pin) {
  const dir = mkdtempSync(join(tmpdir(), 'design-check-'));
  for (const d of ['scripts', 'docs/design', 'packages/ui-studio', 'node_modules/@coachsteff']) mkdirSync(join(dir, d), { recursive: true });
  cpSync(join(root, 'scripts/design-check.mjs'), join(dir, 'scripts/design-check.mjs'));
  cpSync(join(root, 'docs/design/tokens.json'), join(dir, 'docs/design/tokens.json'));
  writeFileSync(join(dir, 'packages/ui-studio/package.json'), JSON.stringify({ dependencies: { '@coachsteff/designed-by-coachsteff': pin } }));
  symlinkSync(pkgDir, join(dir, 'node_modules/@coachsteff/designed-by-coachsteff'));
  return (args) => spawnSync('node', [join(dir, 'scripts/design-check.mjs'), ...args], { encoding: 'utf8' });
}

describe('scripts/design-check.mjs version guard (B-240)', () => {
  it('refuses every mode, the generators included, when the installed package is not the pinned version', () => {
    const run = scratch('github:CoachSteff/designed-by-coachsteff#v9.9.9');
    for (const args of [[], ['--css'], ['--app-css'], ['--table']]) {
      const r = run(args);
      expect(r.status, args.join(' ')).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toContain('but packages/ui-studio pins 9.9.9');
    }
  });

  it('refuses a pin that is not a release tag', () => {
    const r = scratch('github:CoachSteff/designed-by-coachsteff')(['--app-css']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('must pin a release tag');
  });

  it('generates when the pin matches the installed version', () => {
    // The pin the repo has, so a version bump (B-249: v3.0.0) does not need this test edited.
    const pin = JSON.parse(readFileSync(join(root, 'packages/ui-studio/package.json'), 'utf8')).dependencies['@coachsteff/designed-by-coachsteff'];
    const r = scratch(pin)(['--app-css']);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('--cm-bg: var(--color-paper);');
  });
});
