// The step grid (B-022): a pattern tree seen as rows per sound and 4, 8 or 16 steps per cycle. treeToGrid reads
// the lanes of a tree (each lane a sequence of steps, or a stack of them) and gridToTree writes a grid back as a
// stack of one sequence per row. A tree the grid cannot show gets a one-line reason instead, so the grid never
// rewrites what it does not understand. toggleCell turns a click into exactly one operation on the tree.

import type { Operation } from './ops.ts';
import { query } from './query.ts';
import { parseRational, r } from './rational.ts';
import { NODE_TYPES, walk, type PatternDocument, type PatternNode, type RationalString, type Value } from './tree.ts';

export const GRID_STEPS = [4, 8, 16] as const;
export type GridSteps = (typeof GRID_STEPS)[number];
export type GridRow = { sound: Value; cells: boolean[] };
export type Grid = { steps: GridSteps; rows: GridRow[] };

/** A random drop on one step (bd?), kept around the step when the step is edited. */
export type CellDegrade = { id: string; amount: RationalString; seed: number };
/**
 * What plays at one step of a lane; `nodeId` is the atom or silence there, absent in generated lanes. A step with a
 * `?` (B-114) carries it in `degrade`; the step plays some cycles only. Lanes read with lengths (the piano roll,
 * B-103) give a step of weight n (c3@2, c3 _) a `length` of n; the n - 1 steps after a note are `tie` cells, those
 * after a rest plain rests without a node.
 */
export type LaneCell = { value: Value | null; nodeId?: string; degrade?: CellDegrade; length?: number; tie?: true };
/** One layer of the tree: a sequence of plain steps, or a generated one (bd*8, bd(3,8)). */
export type Lane = { id: string; kind: 'seq' | 'generated'; cells: LaneCell[] };

export type GridView =
  | { ok: true; grid: Grid; lanes: Lane[]; rootId: string; stacked: boolean }
  | { ok: false; reason: string };

const isPlain = (n: PatternNode) => n.type === 'atom' || n.type === 'silence';
const hasBelow = (n: PatternNode, type: PatternNode['type']) => [...walk(n)].slice(1).some(({ node }) => node.type === type);
const PARAM_TYPES = new Set<PatternNode['type']>(['fast', 'slow', 'euclid', 'degrade']);

/** Why the grid cannot show `node`, in one line. */
function reasonFor(node: PatternNode): string {
  switch (node?.type) {
    case 'alternate':
      if (hasBelow(node, 'alternate')) return 'Nested alternation (<a <b c>>) changes from cycle to cycle; the grid shows one repeating cycle.';
      if (node.children.every((c) => c.type === node.children[0].type && PARAM_TYPES.has(c.type)))
        return 'A patterned argument (such as bd*<2 4>) changes from cycle to cycle; the grid has one value per step.';
      return 'Alternation (<a b>) changes from cycle to cycle; the grid shows one repeating cycle.';
    case 'slow': return 'Slowing down (/n) stretches the steps over more than one cycle; the grid shows one cycle.';
    case 'rev': return 'rev plays the steps backwards; the grid shows them in order.';
    case 'every': return 'every changes some cycles only; the grid shows one repeating cycle.';
    case 'degrade': return 'Random drops (?) on a group or a whole row do not fit the grid; put ? on single steps, as in bd?.';
    case 'arp': return 'An arpeggiator (^arp) plays its notes one after another; edit it in the arpeggiator panel.';
    case 'stack': return 'Layers inside a step (a, b) do not fit the grid.';
    case 'seq': return 'A subdivided step ([a b]) does not fit the grid; use 8 or 16 steps instead.';
    case 'fast': return 'A sped-up group or a fractional step count (*n) does not fit the grid.';
    case 'euclid': return 'A euclidean rhythm over a group does not fit the grid.';
    case 'atom': return 'A single step (one sound per cycle) does not fit the grid; it shows 4, 8 or 16 steps.';
    case 'silence': return 'A rest on its own has no steps to show; the grid shows 4, 8 or 16 steps.';
    default: return 'This is not a pattern node the grid knows; it shows sequences of steps.';
  }
}

/** Steps of a generated lane (an atom sped up by a whole number, or a euclidean atom), read from its events. */
function generatedCells(node: PatternNode, steps: number): LaneCell[] | undefined {
  const cells: LaneCell[] = Array.from({ length: steps }, () => ({ value: null }));
  const unit = r(1, steps);
  for (const e of query(node, r(0), r(1))) {
    const at = e.whole.begin.mul(r(steps));
    if (at.d !== 1n || !e.whole.end.sub(e.whole.begin).eq(unit)) return undefined;
    cells[Number(at.n)] = { value: e.value };
  }
  return cells;
}

function cellOf(node: PatternNode): LaneCell {
  if (node.type === 'degrade') {
    const { id, amount, seed } = node;
    return { ...cellOf(node.child), degrade: { id, amount, seed } };
  }
  return { value: node.type === 'atom' ? node.value : null, nodeId: node.id };
}

/** The tree of one step of a lane: an atom or a rest, inside its `?` when it has one. */
export const cellNode = (cell: LaneCell, id: string): PatternNode => {
  const step = stepNode(cell.value, id);
  if (!cell.degrade) return step;
  const { id: degradeId, amount, seed } = cell.degrade;
  return { id: degradeId, type: 'degrade', amount, seed, child: step };
};

/** The whole-step weights of a sequence, or why they are not whole steps up to `max` in all. */
function wholeWeights(weights: RationalString[], max: number): number[] | string {
  const ws: number[] = [];
  for (const w of weights) {
    let q;
    try {
      q = parseRational(w);
    } catch {
      return `The length "${w}" is not a number; the grid needs whole steps.`;
    }
    if (q.d !== 1n || q.n < 1n) return `A step of length ${w} does not fit the grid; give each step a whole number of steps.`;
    if (q.n > BigInt(max)) return `A step of ${q.n} steps is longer than the grid shows (up to ${max}).`;
    ws.push(Number(q.n));
  }
  const total = ws.reduce((a, b) => a + b, 0);
  if (total > max) return `${total} steps per cycle; the grid shows up to ${max}.`;
  return ws;
}

function laneOf(node: PatternNode, lengths?: number): Lane | string {
  switch (node.type) {
    case 'seq': {
      const uneven = node.weights?.some((w) => w !== '1');
      if (uneven && lengths === undefined) return 'Steps of uneven length (@ or _) do not fit the grid.';
      const odd = node.children.find((c) => !isPlain(c) && !(c.type === 'degrade' && isPlain(c.child)));
      if (odd) {
        if (odd.type === 'fast' || odd.type === 'euclid') return 'A repeated step (bd*2 or bd(3,8)) inside a row does not fit the grid; use more steps instead.';
        return reasonFor(odd);
      }
      if (!uneven) return { id: node.id, kind: 'seq', cells: node.children.map(cellOf) };
      const ws = wholeWeights(node.children.map((_, i) => node.weights![i] ?? '1'), lengths!);
      if (typeof ws === 'string') return ws;
      const cells: LaneCell[] = [];
      node.children.forEach((c, i) => {
        const cell = cellOf(c);
        if (ws[i] > 1) cell.length = ws[i];
        cells.push(cell);
        for (let k = 1; k < ws[i]; k++) cells.push(cell.value === null ? { value: null } : { value: null, tie: true });
      });
      return { id: node.id, kind: 'seq', cells };
    }
    case 'fast':
    case 'euclid': {
      if (node.child.type === 'degrade') return reasonFor(node.child);
      if (!isPlain(node.child)) return reasonFor(node);
      let steps = node.type === 'euclid' ? node.steps : 0;
      if (node.type === 'fast') {
        let f;
        try {
          f = parseRational(node.factor);
        } catch {
          return `The factor "${node.factor}" is not a number; the grid needs a whole step count.`;
        }
        if (f.n <= 0n) return `A factor of ${node.factor} plays no steps; the grid needs 4, 8 or 16.`;
        if (f.d !== 1n || f.n > 64n) return reasonFor(node);
        steps = Number(f.n);
      }
      if (Number.isInteger(steps) && steps > 64) return `${steps} steps per cycle; the grid shows 4, 8 or 16.`;
      if (!Number.isInteger(steps) || steps < 1)
        return `A euclidean rhythm of ${steps} steps plays no steps; the grid needs 4, 8 or 16.`;
      const cells = generatedCells(node, steps);
      return cells ? { id: node.id, kind: 'generated', cells } : reasonFor(node);
    }
    case 'atom':
      return { id: node.id, kind: 'generated', cells: [{ value: node.value }] };
    case 'silence':
      return { id: node.id, kind: 'generated', cells: [{ value: null }] };
    default:
      return reasonFor(node);
  }
}

/** The grid of a tree, with the lanes it was read from; or the reason it cannot be shown. */
export function treeToGrid(tree: PatternNode | PatternDocument): GridView {
  const read = readLanes(tree, (steps) =>
    (GRID_STEPS as readonly number[]).includes(steps) ? undefined : `${steps} ${steps === 1 ? 'step' : 'steps'} per cycle; the grid shows 4, 8 or 16.`);
  if (!read.ok) return read;
  try {
    return readGrid(read);
  } catch (e) {
    if (e instanceof GridDuplicate) return { ok: false, reason: e.message };
    throw e;
  }
}

/** The lanes of a tree, all of one step count. */
export type LaneView = { ok: true; lanes: Lane[]; steps: number; rootId: string; stacked: boolean };

/**
 * The lanes of a tree, shared by the step grid and the piano roll (B-023): a sequence of steps, a generated
 * lane, or a stack of them, all with one step count that `fits` accepts (it returns the reason otherwise).
 * The reasons name "the grid"; the piano roll renames it. With `lengths` (a step count) steps of whole lengths are
 * read too (c3@2), up to that many steps in all.
 */
export function readLanes(
  tree: PatternNode | PatternDocument,
  fits: (steps: number) => string | undefined,
  lengths?: number,
): LaneView | { ok: false; reason: string } {
  const root = tree && typeof tree === 'object' && 'root' in tree ? tree.root : tree;
  if (!root || typeof root !== 'object' || !(NODE_TYPES as readonly string[]).includes((root as PatternNode).type))
    return { ok: false, reason: reasonFor(root) };
  if (root.type === 'silence') return { ok: false, reason: 'The pattern is empty; write steps such as "bd ~ sd ~" to start a grid.' };
  const stacked = root.type === 'stack';
  const lanes: Lane[] = [];
  for (const layer of stacked ? root.children : [root]) {
    const lane = laneOf(layer, lengths);
    if (typeof lane === 'string') return { ok: false, reason: lane };
    lanes.push(lane);
  }
  const counts = [...new Set(lanes.map((l) => l.cells.length))];
  if (counts.length > 1)
    return { ok: false, reason: `Rows of ${counts.join(' and ')} steps play at once (polymeter); the grid needs one step count.` };
  const steps = counts[0];
  const misfit = fits(steps);
  if (misfit) return { ok: false, reason: misfit };
  return { ok: true, lanes, steps, rootId: root.id, stacked };
}

function readGrid({ lanes, steps, rootId, stacked }: LaneView): GridView {

  const rows: GridRow[] = [];
  const rowOf = new Map<Value, GridRow>();
  for (const lane of lanes) {
    lane.cells.forEach((cell, i) => {
      if (cell.value === null) return;
      let row = rowOf.get(cell.value);
      if (!row) {
        row = { sound: cell.value, cells: Array(steps).fill(false) };
        rowOf.set(cell.value, row);
        rows.push(row);
      }
      if (row.cells[i]) throw new GridDuplicate(cell.value, i);
      row.cells[i] = true;
    });
  }
  return { ok: true, grid: { steps: steps as GridSteps, rows }, lanes, rootId, stacked };
}

class GridDuplicate extends Error {
  constructor(sound: Value, step: number) {
    super(`${sound} plays twice on step ${step + 1}; the grid has one cell per sound and step.`);
  }
}

/** A function handing out ids that are not in `root` yet: g1, g2, ... */
export function freshIds(root: PatternNode, prefix = 'g'): () => string {
  const taken = new Set([...walk(root)].map(({ node }) => node.id));
  let k = 0;
  return () => {
    let id: string;
    do id = `${prefix}${++k}`; while (taken.has(id));
    taken.add(id);
    return id;
  };
}

export const stepNode = (value: Value | null, id: string): PatternNode =>
  value === null ? { id, type: 'silence' } : { id, type: 'atom', value };

const seqOf = (values: (Value | null)[], id: () => string): PatternNode =>
  ({ id: id(), type: 'seq', children: values.map((v) => stepNode(v, id())) });

/** A grid as a tree: one sequence per row, stacked; one row is a plain sequence, no rows a sequence of rests. */
export function gridToTree(grid: Grid, id: () => string = freshIds({ id: '', type: 'silence' })): PatternNode {
  const lanes = grid.rows.map((row) => seqOf(row.cells.map((on) => (on ? row.sound : null)), id));
  if (lanes.length === 0) return seqOf(Array(grid.steps).fill(null), id);
  if (lanes.length === 1) return lanes[0];
  return { id: id(), type: 'stack', children: lanes };
}

/**
 * The one operation that flips the cell of `sound` at `step`. Turning a cell off silences that step, or deletes
 * its lane from the stack when nothing else is left in it. Turning one on fills a silent step of a lane that
 * already plays `sound` (else of the first lane with room), or adds a lane. A generated lane (bd*8) is replaced
 * by the plain sequence it plays, with the step flipped.
 */
export function toggleCell(root: PatternNode, view: Extract<GridView, { ok: true }>, sound: Value, step: number): Operation {
  const id = freshIds(root);
  const flip = (lane: Lane, value: Value | null): Operation => {
    const cell = lane.cells[step];
    // A step with a ? is replaced whole: turned off it is a plain rest, turned on a plain step.
    if (lane.kind === 'seq') return { op: 'replace', id: cell.degrade?.id ?? cell.nodeId!, node: stepNode(value, cell.nodeId!) };
    return { op: 'replace', id: lane.id, node: seqOf(lane.cells.map((c, i) => (i === step ? value : c.value)), id) };
  };

  const playing = view.lanes.find((l) => l.cells[step].value === sound);
  if (playing) {
    const alone = playing.cells.every((c, i) => i === step || c.value === null);
    if (alone && view.stacked && view.lanes.length > 1) return { op: 'delete', id: playing.id };
    return flip(playing, null);
  }
  const free = view.lanes.filter((l) => l.cells[step].value === null);
  const target = free.find((l) => l.cells.some((c) => c.value === sound)) ?? free[0];
  if (target) return flip(target, sound);
  const lane = seqOf(Array.from({ length: view.grid.steps }, (_, i) => (i === step ? sound : null)), id);
  if (view.stacked) return { op: 'insert', parentId: view.rootId, index: view.lanes.length, node: lane };
  return { op: 'replace', id: root.id, node: { id: id(), type: 'stack', children: [root, lane] } };
}
