// The piano roll (B-023): a pattern tree seen as notes on a pitch-by-step plane. It reads the same lanes as the
// step grid (grid.ts), so the same trees open and the same trees stay read-only, each with a one-line reason;
// on top of that every value must be a note (a MIDI number or a name such as c3, see notes.ts). rollToTree writes
// a roll back, and moveNote turns a drag or an arrow key into exactly one operation on the tree.

import type { Operation } from './ops.ts';
import { cellNode, freshIds, readLanes, stepNode, type Lane, type LaneCell } from './grid.ts';
import { noteName, noteNumber } from './notes.ts';
import { findNode, type PatternDocument, type PatternNode, type Value } from './tree.ts';

export const ROLL_MAX_STEPS = 32;

/** One note: its value as the code writes it, its MIDI pitch, its step, and the lane (layer) it is in. */
export type RollNote = { value: Value; pitch: number; step: number; lane: number };
export type Roll = { steps: number; notes: RollNote[] };

export type RollView =
  | { ok: true; roll: Roll; lanes: Lane[]; rootId: string; stacked: boolean }
  | { ok: false; reason: string };

export type RollMove =
  | { ok: true; op: Operation; value: Value }
  | { ok: false; reason: string };

const label = (value: Value) => String(value);

/** The grid's reasons, said of the piano roll. */
function rename(reason: string): string {
  if (reason.startsWith('The pattern is empty')) return 'The pattern is empty; write notes such as "c3 e3 g3 ~" to start a piano roll.';
  return reason.replace(/\bthe grid\b/g, 'the piano roll').replace(/\bThe grid\b/g, 'The piano roll');
}

/** The MIDI pitch of a value, or why it is not a note. */
export function pitchOf(value: Value): number | string {
  const pitch = typeof value === 'number' ? value : noteNumber(value);
  if (pitch === undefined) return `${label(value)} is not a note; the piano roll shows notes such as c3 or 60.`;
  if (!Number.isInteger(pitch)) return `${label(value)} lies between two notes; the piano roll shows whole MIDI notes.`;
  if (pitch < 0 || pitch > 127) return `${label(value)} is outside the MIDI notes 0 to 127.`;
  return pitch;
}

/** The roll of a tree, with the lanes it was read from; or the reason it cannot be shown. */
export function treeToRoll(tree: PatternNode | PatternDocument): RollView {
  const read = readLanes(tree, (steps) =>
    steps <= ROLL_MAX_STEPS ? undefined : `${steps} steps per cycle; the piano roll shows up to ${ROLL_MAX_STEPS}.`);
  if (!read.ok) return { ok: false, reason: rename(read.reason) };
  const notes: RollNote[] = [];
  const at = new Map<string, Value>();
  for (const [lane, { cells }] of read.lanes.entries()) {
    for (const [step, { value }] of cells.entries()) {
      if (value === null) continue;
      const pitch = pitchOf(value);
      if (typeof pitch === 'string') return { ok: false, reason: pitch };
      const key = `${pitch}:${step}`;
      const other = at.get(key);
      if (other !== undefined) {
        const what = label(other) === label(value) ? `${label(value)} plays twice` : `${label(other)} and ${label(value)} play the same note`;
        return { ok: false, reason: `${what} on step ${step + 1}; the piano roll has one note per pitch and step.` };
      }
      at.set(key, value);
      notes.push({ value, pitch, step, lane });
    }
  }
  return { ok: true, roll: { steps: read.steps, notes }, lanes: read.lanes, rootId: read.rootId, stacked: read.stacked };
}

/**
 * A roll as a tree: notes are packed into as few lanes as fit (a note goes to the first lane free at its step),
 * one sequence each, stacked when there is more than one. No notes is a sequence of rests.
 */
export function rollToTree(roll: Roll, id: () => string = freshIds({ id: '', type: 'silence' })): PatternNode {
  const lanes: (Value | null)[][] = [];
  for (const note of roll.notes) {
    let lane = lanes.find((l) => l[note.step] === null);
    if (!lane) lanes.push((lane = Array(roll.steps).fill(null)));
    lane[note.step] = note.value;
  }
  if (lanes.length === 0) lanes.push(Array(roll.steps).fill(null));
  const seqs = lanes.map((l): PatternNode => ({ id: id(), type: 'seq', children: l.map((v) => stepNode(v, id())) }));
  return seqs.length === 1 ? seqs[0] : { id: id(), type: 'stack', children: seqs };
}

/** `pitch` written the way `like` is written: a number stays a number, a name a name (with flats if it had one). */
export function valueAt(like: Value, pitch: number): Value {
  if (typeof like === 'number') return pitch;
  return noteName(pitch, /^[a-g][bf]/i.test(like));
}

const sameCell = (a: LaneCell, b: LaneCell) => a.value === b.value && a.nodeId === b.nodeId && a.degrade?.id === b.degrade?.id;

/**
 * The one operation that moves the note at (`from.lane`, `from.step`) to `to` (a pitch and a step). A note keeps
 * its node id. A move in pitch sets the atom's value; a move in time swaps the note with the rest at its new step,
 * in its own lane if that step is free there, else in another lane, else in a new lane. One changed lane is
 * replaced on its own; a change across lanes replaces the whole stack.
 */
export function moveNote(
  root: PatternNode,
  view: Extract<RollView, { ok: true }>,
  from: { lane: number; step: number },
  to: { pitch: number; step: number },
): RollMove {
  const { steps, notes } = view.roll;
  const note = notes.find((n) => n.lane === from.lane && n.step === from.step);
  if (!note) return { ok: false, reason: `There is no note on step ${from.step + 1} of layer ${from.lane + 1}.` };
  if (!Number.isInteger(to.step) || to.step < 0 || to.step >= steps)
    return { ok: false, reason: `The cycle has steps 1 to ${steps}; a note cannot move to step ${to.step + 1}.` };
  if (!Number.isInteger(to.pitch) || to.pitch < 0 || to.pitch > 127)
    return { ok: false, reason: 'Notes go from MIDI 0 to 127; the note cannot move further.' };
  if (to.pitch === note.pitch && to.step === note.step) return { ok: false, reason: 'The note is already there.' };
  if (notes.some((n) => n !== note && n.pitch === to.pitch && n.step === to.step))
    return { ok: false, reason: `${noteName(to.pitch)} already plays on step ${to.step + 1}.` };

  const value = to.pitch === note.pitch ? note.value : valueAt(note.value, to.pitch);
  const before = view.lanes.map((l) => l.cells);
  const after = before.map((cells) => cells.map((c) => ({ ...c })));
  const own = after[from.lane];
  const moved = own[from.step];
  if (to.step === from.step) {
    moved.value = value;
  } else {
    const order = [from.lane, ...after.keys()].filter((l, i) => i === 0 || l !== from.lane);
    const target = order.find((l) => after[l][to.step].value === null);
    if (target === undefined) {
      own[from.step] = { value: null };
      after.push(Array.from({ length: steps }, (_, i) => (i === to.step ? { value, nodeId: moved.nodeId, degrade: moved.degrade } : { value: null })));
    } else {
      // The note and the rest it lands on trade places, ids and all.
      const rest = after[target][to.step];
      // A note with a ? takes it along (B-114).
      after[target][to.step] = { value, nodeId: moved.nodeId, degrade: moved.degrade };
      own[from.step] = { value: null, nodeId: rest.nodeId, degrade: rest.degrade };
    }
  }

  const id = freshIds(root);
  const laneNode = (cells: LaneCell[], laneId?: string): PatternNode =>
    ({ id: laneId ?? id(), type: 'seq', children: cells.map((c) => cellNode(c, c.nodeId ?? id())) });
  const changed = before.flatMap((cells, l) => (cells.every((c, i) => sameCell(c, after[l][i])) ? [] : [l]));

  if (after.length === before.length && changed.length === 1) {
    const l = changed[0];
    const lane = view.lanes[l];
    const node = findNode(root, lane.id)!;
    if (node.type === 'atom') return { ok: true, value, op: { op: 'set-param', id: node.id, param: 'value', value } };
    const cells = before[l].flatMap((c, i) => (sameCell(c, after[l][i]) ? [] : [i]));
    const cell = after[l][cells[0]];
    if (lane.kind === 'seq' && cells.length === 1 && cell.value !== null && before[l][cells[0]].value !== null)
      return { ok: true, value, op: { op: 'set-param', id: cell.nodeId!, param: 'value', value } };
    return { ok: true, value, op: { op: 'replace', id: lane.id, node: laneNode(after[l], lane.id) } };
  }

  const children = after.map((cells, l) => {
    if (l < before.length && !changed.includes(l)) return structuredClone(findNode(root, view.lanes[l].id)!);
    return laneNode(cells, view.lanes[l]?.id);
  });
  const stack: PatternNode = { id: view.stacked ? view.rootId : id(), type: 'stack', children };
  return { ok: true, value, op: { op: 'replace', id: root.id, node: stack } };
}
