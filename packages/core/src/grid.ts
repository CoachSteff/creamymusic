// The step grid (B-022): a pattern tree seen as rows per sound and 4, 8 or 16 steps per cycle. treeToGrid reads
// the lanes of a tree (each lane a sequence of steps, or a stack of them) and gridToTree writes a grid back as a
// stack of one sequence per row. A tree the grid cannot show gets a one-line reason instead, so the grid never
// rewrites what it does not understand. toggleCell turns a click into exactly one operation on the tree.
// Lanes of different step counts (polymeter, B-104: bd*4, hh*6) are shown on the least common multiple of their
// steps, up to GRID_MAX_STEPS; a coarser lane has longer cells (`span` view steps each) and keeps its own count.

import type { Operation } from './ops.ts';
import { query } from './query.ts';
import { parseRational, r } from './rational.ts';
import { NODE_TYPES, walk, type PatternDocument, type PatternNode, type RationalString, type Value } from './tree.ts';

export const GRID_STEPS = [4, 8, 16] as const;
export type GridSteps = (typeof GRID_STEPS)[number];
/** The most view steps a polymeter grid shows (B-104); one step count stays 4, 8 or 16. */
export const GRID_MAX_STEPS = 64;
/**
 * One sound: whether it plays on each of its own steps. In polymeter a row's step is `span` view steps long (it
 * plays in lanes of steps / span steps); `span` is left out when it is 1. `degrade` is the amount of a `?` on the
 * whole row (bd*4?, B-136), when every lane the sound plays in has a `?` of that amount. `mixer` says the strip
 * settings of its lanes (B-172), such as "gain 0.5, muted", when every lane the sound plays in has the same ones.
 */
export type GridRow = { sound: Value; cells: boolean[]; span?: number; degrade?: RationalString; mixer?: string };
/** `steps` is 4, 8 or 16, or in polymeter the least common multiple of the lanes' step counts. */
export type Grid = { steps: number; rows: GridRow[] };

/** A random drop on one step (bd?), kept around the step when the step is edited. */
export type CellDegrade = { id: string; amount: RationalString; seed: number };
/**
 * What plays at one step of a lane; `nodeId` is the atom or silence there, absent in generated lanes. A step with a
 * `?` (B-114) carries it in `degrade`; the step plays some cycles only. Lanes read with lengths (the piano roll,
 * B-103) give a step of weight n (c3@2, c3 _) a `length` of n; the n - 1 steps after a note are `tie` cells, those
 * after a rest plain rests without a node.
 */
export type LaneCell = { value: Value | null; nodeId?: string; degrade?: CellDegrade; length?: number; tie?: true };
/**
 * One layer of the tree: a sequence of plain steps, or a generated one (bd*8, bd(3,8)). A `?` on the whole layer
 * (bd*4?, [bd sd]?, B-136) is its `degrade`; `id` is then the node inside it, and `outerId` (the `?`) is what
 * stands for the layer in a stack.
 */
export type Lane = { id: string; kind: 'seq' | 'generated'; cells: LaneCell[]; degrade?: CellDegrade; strips?: LaneStrip[] };

/**
 * A mixer node around a whole layer (bd*4^gain(0.5), [c3 e3]^solo, B-172), outermost first and outside its `?`.
 * The grid and the roll edit what is inside and keep these as they are.
 */
export type LaneStrip = { id: string; type: 'gain' | 'pan' | 'mute' | 'solo'; amount?: RationalString };

/** The node that stands for `lane` in its stack: its outermost mixer node, else its `?`, else the lane itself. */
export const outerId = (lane: Lane) => lane.strips?.[0]?.id ?? lane.degrade?.id ?? lane.id;

/** Whether `lane` is soloed (a ^solo around the whole layer); once one layer is, only soloed layers play. */
export const isSoloedLane = (lane: Lane) => !!lane.strips?.some((s) => s.type === 'solo');

/** Whether `lane`, one of `lanes`, is heard (B-183): it is not muted, and it is soloed or no layer is. */
export const isHeardLane = (lanes: Lane[]) => (lane: Lane) =>
  !lane.strips?.some((s) => s.type === 'mute') && (isSoloedLane(lane) || !lanes.some(isSoloedLane));

/**
 * A new lane `node` among `lanes`, soloed when `solo` and another layer is (B-177): under solo an unsoloed new
 * layer would be silent, and soloing it too leaves the code the user wrote as it was.
 */
export const newLane = (lanes: Lane[], node: PatternNode, id: () => string, solo = true): PatternNode =>
  solo && lanes.some(isSoloedLane) ? { id: id(), type: 'solo', child: node } : node;

/** `node`, the lane's sequence, inside the lane's `?` and mixer nodes, as the code had them. */
export function wrapLane(lane: Lane, node: PatternNode): PatternNode {
  let out = node;
  if (lane.degrade) {
    const { id, amount, seed } = lane.degrade;
    out = { id, type: 'degrade', amount, seed, child: out };
  }
  for (const s of [...(lane.strips ?? [])].reverse()) {
    out = s.type === 'gain' || s.type === 'pan' ? { id: s.id, type: s.type, amount: s.amount!, child: out } : { id: s.id, type: s.type, child: out };
  }
  return out;
}

const decimal = (amount: RationalString) => String(parseRational(amount).toNumber());

/** The mixer settings of a lane in words ("gain 0.5, pan 0.25, muted, solo"), or '' when it has none. */
export function mixerWords(lane: Lane): string {
  // Of two nodes of one kind the outer one counts, as in the mixer (stripsOf).
  const of = (type: LaneStrip['type']) => lane.strips?.find((s) => s.type === type);
  const [gain, pan] = [of('gain'), of('pan')];
  return [gain && `gain ${decimal(gain.amount!)}`, pan && `pan ${decimal(pan.amount!)}`, of('mute') && 'muted', of('solo') && 'solo']
    .filter(Boolean)
    .join(', ');
}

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
    case 'degrade': return 'Random drops (?) on a group inside a row or on layers together do not fit the grid; put ? on a step or a row.';
    case 'arp': return 'An arpeggiator (^arp) plays its notes one after another; edit it in the arpeggiator panel.';
    case 'gain':
    case 'pan':
    case 'mute':
    case 'solo': return 'Mixer settings (^gain, ^pan, ^mute, ^solo) on a step or a group inside a row do not fit the grid; put them on a whole row or layer.';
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
    case 'degrade': {
      // A ? on a whole row (bd*4?, [bd sd]?, B-136): the row inside it, with the ? kept around it.
      const inner = node.child;
      if (inner.type !== 'seq' && inner.type !== 'fast' && inner.type !== 'euclid') return reasonFor(node);
      const lane = laneOf(inner, lengths);
      if (typeof lane === 'string') return lane;
      const { id, amount, seed } = node;
      return { ...lane, degrade: { id, amount, seed } };
    }
    case 'gain':
    case 'pan':
    case 'mute':
    case 'solo': {
      // Mixer settings on a whole row or layer (B-172): the row inside them, with the settings kept around it.
      const lane = laneOf(node.child, lengths);
      if (typeof lane === 'string') return lane;
      const strip: LaneStrip = node.type === 'gain' || node.type === 'pan' ? { id: node.id, type: node.type, amount: node.amount } : { id: node.id, type: node.type };
      return { ...lane, strips: [strip, ...(lane.strips ?? [])] };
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
  const read = readLanes(tree, (steps, counts) => {
    if (counts.length > 1) return steps <= GRID_MAX_STEPS ? undefined : polymeterReason(counts, steps, GRID_MAX_STEPS);
    return (GRID_STEPS as readonly number[]).includes(steps) ? undefined : `${steps} ${steps === 1 ? 'step' : 'steps'} per cycle; the grid shows 4, 8 or 16.`;
  });
  if (!read.ok) return read;
  try {
    return readGrid(read);
  } catch (e) {
    if (e instanceof GridDuplicate) return { ok: false, reason: e.message };
    throw e;
  }
}

/**
 * The lanes of a tree. `steps` is their step count, or in polymeter (lanes of different counts) the least common
 * multiple of their counts: a lane's step then lasts steps / cells.length view steps (`spanOf`).
 */
export type LaneView = { ok: true; lanes: Lane[]; steps: number; rootId: string; stacked: boolean };

/** How many view steps one step of `lane` lasts in a view of `steps` steps. */
export const spanOf = (steps: number, lane: Lane) => steps / lane.cells.length;

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/** The least common multiple of `counts`; it stops growing past `cap`. */
function lcm(counts: number[], cap = 1 << 20): number {
  let m = 1;
  for (const c of counts) {
    m = (m / gcd(m, c)) * c;
    if (m > cap) return m;
  }
  return m;
}

/** Why lanes of `counts` steps, `steps` view steps together, do not fit a view of up to `max` steps. */
export const polymeterReason = (counts: number[], steps: number, max: number) =>
  `Rows of ${counts.join(' and ')} steps play at once (polymeter) on ${steps > 1 << 20 ? 'too many' : steps} steps; the grid shows up to ${max}.`;

/**
 * The lanes of a tree, shared by the step grid and the piano roll (B-023): a sequence of steps, a generated
 * lane, or a stack of them. `fits` gets the view's step count (the least common multiple in polymeter) and the
 * lanes' own counts, and returns the reason when the view cannot show them.
 * The reasons name "the grid"; the piano roll renames it. With `lengths` (a step count) steps of whole lengths are
 * read too (c3@2), up to that many steps in all.
 */
export function readLanes(
  tree: PatternNode | PatternDocument,
  fits: (steps: number, counts: number[]) => string | undefined,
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
  const steps = lcm(counts);
  const misfit = fits(steps, counts);
  if (misfit) return { ok: false, reason: misfit };
  return { ok: true, lanes, steps, rootId: root.id, stacked };
}

function readGrid({ lanes, steps, rootId, stacked }: LaneView): GridView {
  const rows: GridRow[] = [];
  const rowOf = new Map<Value, GridRow>();
  // The amount of the ? on every lane a sound plays in, or null when its lanes differ.
  const amounts = new Map<Value, RationalString | null>();
  const mixers = new Map<Value, string | null>();
  for (const lane of lanes) {
    const span = spanOf(steps, lane);
    lane.cells.forEach((cell, i) => {
      if (cell.value === null) return;
      let row = rowOf.get(cell.value);
      if (!row) {
        row = { sound: cell.value, cells: Array(lane.cells.length).fill(false), ...(span === 1 ? {} : { span }) };
        rowOf.set(cell.value, row);
        rows.push(row);
      }
      const other = row.span ?? 1;
      if (other !== span) throw new GridDuplicate(`${cell.value} plays in rows of ${steps / other} and ${lane.cells.length} steps (polymeter); the grid shows each sound at one step count.`);
      if (row.cells[i]) throw new GridDuplicate(`${cell.value} plays twice on step ${i * span + 1}; the grid has one cell per sound and step.`);
      row.cells[i] = true;
      const amount = lane.degrade?.amount ?? null;
      amounts.set(cell.value, amounts.has(cell.value) && amounts.get(cell.value) !== amount ? null : amount);
      const mixer = mixerWords(lane);
      mixers.set(cell.value, mixers.has(cell.value) && mixers.get(cell.value) !== mixer ? null : mixer);
    });
  }
  for (const row of rows) {
    const amount = amounts.get(row.sound);
    if (amount) row.degrade = amount;
    const mixer = mixers.get(row.sound);
    if (mixer) row.mixer = mixer;
  }
  return { ok: true, grid: { steps, rows }, lanes, rootId, stacked };
}

class GridDuplicate extends Error {}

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
 * The one operation that flips the cell of `sound` at view step `step`. Turning a cell off silences that step, or
 * deletes its lane from the stack when nothing else is left in it. Turning one on fills a silent step of a lane
 * that already plays `sound` (else of the first lane with room), or adds a lane. A generated lane (bd*8) is
 * replaced by the plain sequence it plays, with the step flipped. In polymeter only lanes whose steps last `span`
 * view steps (the sound's row's, else 1) are looked at, and a new lane has that many steps, so every lane keeps
 * its own step count.
 */
export function toggleCell(
  root: PatternNode,
  view: Extract<GridView, { ok: true }>,
  sound: Value,
  step: number,
  span = view.grid.rows.find((r) => r.sound === sound)?.span ?? 1,
): Operation {
  const id = freshIds(root);
  const at = Math.floor(step / span);
  const flip = (lane: Lane, value: Value | null): Operation => {
    const cell = lane.cells[at];
    // A step with a ? is replaced whole: turned off it is a plain rest, turned on a plain step. A ? on the whole lane
    // and its mixer nodes stay, around the step or around the plain sequence a generated lane becomes (B-136, B-172).
    if (lane.kind === 'seq') return { op: 'replace', id: cell.degrade?.id ?? cell.nodeId!, node: stepNode(value, cell.nodeId!) };
    return { op: 'replace', id: lane.id, node: seqOf(lane.cells.map((c, i) => (i === at ? value : c.value)), id) };
  };

  const lanes = view.lanes.filter((l) => spanOf(view.grid.steps, l) === span);
  const playing = lanes.find((l) => l.cells[at].value === sound);
  if (playing) {
    const alone = playing.cells.every((c, i) => i === at || c.value === null);
    if (alone && view.stacked && view.lanes.length > 1) return { op: 'delete', id: outerId(playing) };
    return flip(playing, null);
  }
  // Under solo and mute (B-177, B-183) a new row, or one heard now, is kept audible: its step goes into a heard lane
  // (unmuted, and soloed when any layer is), else into a new lane, soloed when another layer is. A row only in
  // silent lanes stays where it is.
  const heardLane = isHeardLane(view.lanes);
  const home = view.lanes.filter((l) => l.cells.some((c) => c.value === sound));
  const heard = home.length === 0 || home.some(heardLane);
  const free = lanes.filter((l) => l.cells[at].value === null);
  const target = free.find((l) => l.cells.some((c) => c.value === sound)) ?? free.find((l) => !heard || heardLane(l));
  if (target) return flip(target, sound);
  const seq = seqOf(Array.from({ length: view.grid.steps / span }, (_, i) => (i === at ? sound : null)), id);
  const lane = newLane(view.lanes, seq, id, heard);
  if (view.stacked) return { op: 'insert', parentId: view.rootId, index: view.lanes.length, node: lane };
  return { op: 'replace', id: root.id, node: { id: id(), type: 'stack', children: [root, lane] } };
}
