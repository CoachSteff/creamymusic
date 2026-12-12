// B-027: everything the parser makes, and every pattern document in the repo, uses only allowed names.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateNames } from '@creamymusic/core';
import { fixture } from '../../core/src/fixture.ts';
import { parseDocument } from './parse.ts';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const SKIP = new Set(['node_modules', '.git', 'dist', 'out', 'test-results', 'playwright-report']);

function files(dir: string, ext: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP.has(name)) return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p, ext) : p.endsWith(ext) ? [p] : [];
  });
}

const parses = (src: string) => {
  try { parseDocument(src); return true; } catch { return false; }
};

describe('validateNames on real documents', () => {
  it('passes every B-053 behaviour case', () => {
    const dir = fileURLToPath(new URL('../test/behaviour/', import.meta.url));
    let count = 0;
    for (const f of files(dir, '.json')) {
      for (const c of JSON.parse(readFileSync(f, 'utf8')).cases as { id: string; src: string }[]) {
        expect(validateNames(parseDocument(c.src)), c.id).toEqual([]);
        count++;
      }
    }
    expect(count).toBeGreaterThan(0);
    console.log(`B-027: ${count} behaviour cases, 0 name issues`);
  });

  it('passes every pattern-document fixture in the repo', () => {
    const docs: { where: string; doc: unknown }[] = [{ where: 'packages/core/src/fixture.ts', doc: fixture() }];
    for (const f of files(repo, '.json')) {
      let data: unknown;
      try { data = JSON.parse(readFileSync(f, 'utf8')); } catch { continue; }
      const d = data as { version?: unknown; root?: unknown };
      if (d && typeof d === 'object' && d.version === 1 && d.root && typeof d.root === 'object') docs.push({ where: f, doc: data });
    }
    for (const { where, doc } of docs) expect(validateNames(doc), where).toEqual([]);
    expect(docs.length).toBeGreaterThan(0);
    console.log(`B-027: ${docs.length} pattern-document fixtures, 0 name issues`);
  });

  it('passes every mini-notation example fenced in docs/ that parses', () => {
    const found: string[] = [];
    for (const f of files(join(repo, 'docs'), '.md')) {
      // Code fences only: a `mini` fence is mini-notation as a whole; in a JS fence the double-quoted strings are.
      for (const [, lang, block] of readFileSync(f, 'utf8').matchAll(/^```(\w*)[^\n]*\n([\s\S]*?)^```/gm)) {
        const sources = lang === 'mini' ? [block.trim()]
          : ['js', 'javascript', 'ts', 'typescript', 'strudel'].includes(lang) ? [...block.matchAll(/"([^"\n]*)"/g)].map((m) => m[1])
          : [];
        for (const src of sources) if (src && parses(src)) found.push(src);
      }
    }
    for (const src of found) expect(validateNames(parseDocument(src)), src).toEqual([]);
    expect(found.length).toBeGreaterThan(0);
    console.log(`B-027: ${found.length} docs examples, 0 name issues`);
  });
});
