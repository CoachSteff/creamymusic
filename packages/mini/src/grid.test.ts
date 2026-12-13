// B-022: the step grid of packages/core (treeToGrid, gridToTree, toggleCell), tested on trees written in
// mini-notation, and the printer that brings a grid edit back to the code.

import { describe, expect, it } from 'vitest';
import {
  apply, gridToTree, makeDocument, query, r, toggleCell, treeToGrid, validateDocument, walk,
  type Grid, type GridView, type PatternNode, type Value,
} from '@creamymusic/core';
import { parseMini, printMini } from './index.ts';

/** Events over 4 cycles without node ids: what is heard, not which node made it. */
const heard = (node: PatternNode) =>
  query(node, r(0), r(4))
    .map((e) => `${e.whole.begin}-${e.whole.end}|${e.part.begin}-${e.part.end}|${typeof e.value}:${e.value}`)
    .sort();

const shown = (src: string) => {
  const view = treeToGrid(parseMini(src));
  if (!view.ok) throw new Error(`${src}: ${view.reason}`);
  return view;
};

/** A grid as sound -> "x..x", without empty rows, for comparing grids whatever their row order. */
const cells = (grid: Grid) =>
  Object.fromEntries(grid.rows
    .filter((row) => row.cells.some(Boolean))
    .map((row) => [`${typeof row.sound}:${row.sound}`, row.cells.map((on) => (on ? 'x' : '.')).join('')]));

const FIXTURES = [
  'bd hh sd hh',
  'bd ~ ~ ~',
  'bd ~ sd ~, hh hh hh hh',
  'hh*8',
  'hh*16',
  'bd(3,8)',
  'bd(5,8,2)',
  'bd(3,8), hh*8',
  'bd(7,16,-3)',
  'bd ~ ~ bd ~ ~ bd ~, ~ ~ sd ~ ~ ~ sd ~, hh*8',
  '~ ~ ~ ~',
  '0 2 4 7',
  'c3 e3 g3 c4 ~ ~ ~ ~',
  'bd:3 ~ bd:1 ~',
  'bd sd bd sd, sd bd sd bd',
  'bd*4, ~ cp ~ cp',
  'bd ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~',
  'hh(11,16)',
  'bd ~ sd ~, ~ hh ~ hh, oh ~ ~ ~',
  'lt mt ht ~ lt mt ht ~',
  'bd(3,8,9)',
  'cp(0,4)',
  'bd(4,4)',
  'bd bd bd bd',
  '~ bd ~ bd ~ bd ~ bd, hh*8, ~ ~ sd ~ ~ ~ sd ~',
  '1 ~ 3 ~ 5 ~ 7 ~',
  'bd(3,16), sd(2,16,4), hh*16',
  'rim ~ ~ rim ~ ~ rim ~ ~ ~ rim ~ ~ ~ ~ ~',
  'bd - sd -',
  'bd ~ sd ~,\n hh ~ hh ~,\n ~ cp ~ ~',
  'bd(0,8)',
  'bd(8,8)',
];

describe('treeToGrid and gridToTree', () => {
  it('has at least 30 fixtures', () => expect(new Set(FIXTURES).size).toBeGreaterThanOrEqual(30));

  for (const src of FIXTURES) {
    it(`${JSON.stringify(src)}: tree to grid and back plays the same events over 4 cycles`, () => {
      const tree = parseMini(src);
      const view = shown(src);
      expect([4, 8, 16]).toContain(view.grid.steps);
      const back = gridToTree(view.grid);
      expect(validateDocument(makeDocument(back))).toEqual([]);
      expect(heard(back)).toEqual(heard(tree));
      // The grid of the tree written back is the same grid.
      expect(treeToGrid(back)).toMatchObject({ ok: true, grid: view.grid });
    });
  }

  it('reads one row per sound, in order of first appearance', () => {
    expect(shown('bd hh sd hh').grid).toEqual({
      steps: 4,
      rows: [
        { sound: 'bd', cells: [true, false, false, false] },
        { sound: 'hh', cells: [false, true, false, true] },
        { sound: 'sd', cells: [false, false, true, false] },
      ],
    });
    expect(shown('0 2 4 7').grid.rows.map((row) => row.sound)).toEqual([0, 2, 4, 7]);
  });

  it('round-trips 200 seeded random grids', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    for (let k = 0; k < 200; k++) {
      const steps = ([4, 8, 16] as const)[k % 3];
      const sounds = ['bd', 'sd', 'hh', 'cp', 60].slice(0, 1 + (k % 5));
      const grid: Grid = { steps, rows: sounds.map((sound) => ({ sound, cells: Array.from({ length: steps }, () => rand() < 0.4) })) };
      grid.rows[0].cells[k % steps] = true;
      const tree = gridToTree(grid);
      const view = treeToGrid(tree);
      expect(view.ok).toBe(true);
      expect(cells((view as Extract<GridView, { ok: true }>).grid)).toEqual(cells(grid));
      // And the printed code of that tree plays the same.
      expect(heard(parseMini(printMini(tree).text))).toEqual(heard(tree));
    }
  });
});

describe('trees the grid cannot show open read-only with a one-line reason', () => {
  const sw = (id: string, children: PatternNode[]): PatternNode => ({ id, type: 'seq', children });
  const at = (id: string, value: Value): PatternNode => ({ id, type: 'atom', value });
  const CASES: [string, PatternNode | string, RegExp][] = [
    ['alternation', '<bd sd> hh hh hh', /^Alternation/],
    ['nested alternation', '<bd <sd cp>> ~ ~ ~', /^Nested alternation/],
    ['nested alternation inside a row', 'bd <sd <cp rim>> hh hh', /^Nested alternation/],
    // Polymeter opens since B-104, on the least common multiple of the lanes' steps up to GRID_MAX_STEPS.
    ['polymeter on too many steps', 'bd*5, hh*16', /^Rows of 5 and 16 steps play at once \(polymeter\) on 80 steps; the grid shows up to 64\./],
    ['polymeter, one sound at two step counts', 'bd*4, bd ~ ~ ~ ~ ~', /^bd plays in rows of 4 and 6 steps \(polymeter\); the grid shows each sound at one step count\./],
    ['patterned argument (bd*<2 4>, as a tree)', '<bd*2 bd*4>', /^A patterned argument/],
    ['patterned argument (euclid pulses per cycle, as a tree)', '<bd(3,8) bd(5,8)>', /^A patterned argument/],
    ['uneven steps', 'bd@3 sd', /uneven length/],
    ['a subdivided step', '[bd bd] sd hh hh', /subdivided step/],
    ['a repeated step inside a row', 'bd*2 sd hh hh', /repeated step/],
    ['random drops on a group', '[bd sd]? hh hh', /^Random drops \(\?\) on a group/],
    ['random drops on a whole row', 'bd*4?', /^Random drops \(\?\) on a group or a whole row/],
    ['random drops inside a sped-up step', 'bd?*4', /^Random drops/],
    ['slow inside a row', 'bd sd hh cp/2', /Slowing down/],
    ['three steps', 'bd sd hh', /^3 steps per cycle/],
    ['one step', 'bd', /^1 step per cycle/],
    ['empty', '', /empty/],
    ['the same sound twice on a step', 'bd ~ ~ ~, bd sd ~ ~', /bd plays twice on step 1/],
    ['every', { id: 'v', type: 'every', n: 2, transform: { op: 'rev' }, child: sw('q', [at('a', 'bd'), at('b', 'sd'), at('c', 'hh'), at('d', 'cp')]) }, /^every/],
    ['rev', { id: 'v', type: 'rev', child: sw('q', [at('a', 'bd'), at('b', 'sd'), at('c', 'hh'), at('d', 'cp')]) }, /^rev/],
    ['a fractional factor', 'bd*1.5', /fractional/],
  ];

  it('has at least 5 cases, including nested alternation, polymeter and patterned arguments', () => {
    expect(CASES.length).toBeGreaterThanOrEqual(5);
  });

  for (const [name, input, reason] of CASES) {
    it(name, () => {
      const tree = typeof input === 'string' ? parseMini(input) : input;
      const before = structuredClone(tree);
      const view = treeToGrid(tree);
      expect(view.ok).toBe(false);
      const text = (view as { reason: string }).reason;
      expect(text).toMatch(reason);
      expect(text).not.toMatch(/\n/);
      expect(text.length).toBeLessThan(130);
      expect(tree).toEqual(before);
    });
  }

  it('never throws on raw nodes: zero or broken factors and step counts, documents, non-nodes', () => {
    const bd: PatternNode = { id: 'a', type: 'atom', value: 'bd' };
    const raw: [unknown, RegExp][] = [
      [{ id: 'f', type: 'fast', factor: '0', child: bd }, /factor of 0 plays no steps/],
      [{ id: 'f', type: 'fast', factor: '-4', child: bd }, /factor of -4 plays no steps/],
      [{ id: 'f', type: 'fast', factor: 'x', child: bd }, /not a number/],
      [{ id: 'e', type: 'euclid', pulses: 0, steps: 0, rotation: 0, child: bd }, /0 steps plays no steps/],
      [{ id: 'e', type: 'euclid', pulses: 3, steps: 1e6, rotation: 0, child: bd }, /1000000 steps per cycle/],
      [{ id: 'q', type: 'seq', children: [] }, /^0 steps per cycle/],
      [{ id: 'x', type: 'nonsense' }, /not a pattern node/],
      [undefined, /not a pattern node/],
    ];
    for (const [node, reason] of raw) {
      const view = treeToGrid(node as PatternNode);
      expect(view.ok).toBe(false);
      expect((view as { reason: string }).reason).toMatch(reason);
      expect((view as { reason: string }).reason).not.toMatch(/undefined|\n/);
    }
    // A whole document is read through its root.
    expect(treeToGrid(makeDocument(parseMini('bd(0,8)')))).toMatchObject({ ok: true, grid: { steps: 8, rows: [] } });
    expect(treeToGrid(makeDocument(parseMini('bd(8,8)')))).toMatchObject({ ok: true, grid: { steps: 8, rows: [{ sound: 'bd' }] } });
  });

  it('patterned arguments written inline do not parse, so they never reach the grid', () => {
    expect(() => parseMini('bd*<2 4>')).toThrow(/patterned/);
  });
});

describe('toggleCell: one operation per click', () => {
  const toggled = (src: string, sound: Value, step: number) => {
    const doc = makeDocument(parseMini(src));
    const view = shown(src);
    const op = toggleCell(doc.root, view, sound, step);
    const next = apply(doc, op);
    const after = treeToGrid(next.root);
    if (!after.ok) throw new Error(after.reason);
    return { op, before: view.grid, after: after.grid, next };
  };
  const expected = (grid: Grid, sound: Value, step: number) => {
    const c = cells(grid);
    const key = `${typeof sound}:${sound}`;
    const row = (c[key] ?? '.'.repeat(grid.steps)).split('');
    row[step] = row[step] === 'x' ? '.' : 'x';
    if (row.includes('x')) c[key] = row.join('');
    else delete c[key];
    return c;
  };

  for (const src of FIXTURES) {
    it(`${JSON.stringify(src)}: every cell, and a new sound, flips exactly that cell`, () => {
      const view = shown(src);
      const sounds: Value[] = [...view.grid.rows.map((row) => row.sound), 'newsound'];
      for (const sound of sounds) {
        for (let step = 0; step < view.grid.steps; step++) {
          const { before, after } = toggled(src, sound, step);
          expect(cells(after), `${String(sound)} step ${step + 1}`).toEqual(expected(before, sound, step));
        }
      }
    });
  }

  it('uses the smallest operation: replace one step, delete an emptied lane, insert a lane', () => {
    expect(toggled('bd ~ sd ~', 'bd', 1).op).toEqual({ op: 'replace', id: 'n2', node: { id: 'n2', type: 'atom', value: 'bd' } });
    expect(toggled('bd ~ sd ~', 'sd', 2).op).toEqual({ op: 'replace', id: 'n3', node: { id: 'n3', type: 'silence' } });
    expect(toggled('bd ~ ~ ~, ~ ~ sd ~', 'sd', 2).op).toEqual({ op: 'delete', id: 'n10' });
    const inserted = toggled('bd sd bd sd, sd bd sd bd', 'cp', 0).op;
    expect(inserted).toMatchObject({ op: 'insert', parentId: 'n11', index: 2, node: { type: 'seq' } });
    expect(toggled('bd hh sd hh', 'cp', 0).op).toMatchObject({ op: 'replace', id: 'n5', node: { type: 'stack' } });
    expect(toggled('hh*8', 'hh', 3).op).toMatchObject({ op: 'replace', id: 'n2', node: { type: 'seq' } });
  });

  it('keeps every untouched node id', () => {
    const { next } = toggled('bd ~ sd ~, hh hh hh hh', 'bd', 2);
    const ids = new Set([...walk(next.root)].map(({ node }) => node.id));
    for (const { node } of walk(parseMini('bd ~ sd ~, hh hh hh hh'))) expect(ids.has(node.id)).toBe(true);
  });
});

describe('a ? on a single step (B-114)', () => {
  it('shows the step and keeps its ? when another cell is flipped', () => {
    const doc = makeDocument(parseMini('bd? ~ sd?0.25 ~, hh*4'));
    const view = treeToGrid(doc.root);
    if (!view.ok) throw new Error(view.reason);
    expect(cells(view.grid)).toEqual({ 'string:bd': 'x...', 'string:sd': '..x.', 'string:hh': 'xxxx' });
    expect(view.lanes[0].cells.map((c) => c.degrade?.amount)).toEqual(['0.5', undefined, '1/4', undefined]);
    const next = apply(doc, toggleCell(doc.root, view, 'bd', 1));
    expect(printMini(next.root).text).toBe('bd? bd sd?0.25 ~, hh*4');
  });

  it('turns a step with a ? off as a plain rest, and on again as a plain step', () => {
    const doc = makeDocument(parseMini('bd? sd hh? hh'));
    const view = treeToGrid(doc.root);
    if (!view.ok) throw new Error(view.reason);
    const off = apply(doc, toggleCell(doc.root, view, 'bd', 0));
    expect(validateDocument(off)).toEqual([]);
    expect(printMini(off.root).text).toBe('~ sd hh? hh');
    const offView = treeToGrid(off.root);
    if (!offView.ok) throw new Error(offView.reason);
    expect(printMini(apply(off, toggleCell(off.root, offView, 'bd', 0)).root).text).toBe('bd sd hh? hh');
  });
});

describe('printMini', () => {
  const SOURCES = [
    ...FIXTURES,
    '[bd sd] hh', '<bd sd cp>', 'bd <sd cp>, hh*2', 'bd@3 sd', 'bd*0.5 sd@1.5', 'bd/2', '[bd, sd] hh', 'a [b [c d]]',
    'bd(3,8,-2)', '<[bd sd] cp>', 'c#4 -2 0.5 bd:3', 'café',
  ];

  for (const src of SOURCES) {
    it(`${JSON.stringify(src)}: parse, print and parse again plays the same, with the parser's spans`, () => {
      const tree = parseMini(src);
      const { text, root } = printMini(tree);
      const again = parseMini(text);
      expect(heard(again)).toEqual(heard(tree));
      // The printed tree carries the spans the parser gives the printed text, node for node.
      const spans = (n: PatternNode) => [...walk(n)].map(({ node }) => [node.type, node.span]);
      expect(spans(root)).toEqual(spans(again));
      // Printing is stable.
      expect(printMini(again).text).toBe(text);
    });
  }

  it('writes rows one per line when asked, and spans follow', () => {
    const tree = gridToTree({ steps: 4, rows: [{ sound: 'bd', cells: [true, false, true, false] }, { sound: 'hh', cells: [true, true, true, true] }] });
    const { text, root } = printMini(tree, { layerSeparator: ',\n ' });
    expect(text).toBe('bd ~ bd ~,\n hh hh hh hh');
    const hh = [...walk(root)].map(({ node }) => node).filter((n) => n.type === 'atom' && n.value === 'hh');
    expect(hh.map((n) => text.slice(n.span!.start, n.span!.end))).toEqual(['hh', 'hh', 'hh', 'hh']);
  });

  it('refuses what mini-notation cannot say', () => {
    const at = (value: Value): PatternNode => ({ id: 'a', type: 'atom', value });
    expect(() => printMini(at('two words'))).toThrow(/no mini-notation form/);
    expect(() => printMini(at('1'))).toThrow(/no mini-notation form/);
    expect(() => printMini({ id: 'f', type: 'fast', factor: '1/3', child: at('bd') })).toThrow(/exact decimal/);
    expect(() => printMini({ id: 'v', type: 'rev', child: at('bd') })).toThrow(/rev node has no mini-notation form/);
    expect(() => printMini({ id: 'v', type: 'every', n: 2, transform: { op: 'rev' }, child: at('bd') })).toThrow(/every node has no mini-notation form/);
  });
});
