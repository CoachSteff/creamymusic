// The piano roll (B-023): a pattern tree seen as notes on a pitch-by-step plane. It reads the same lanes as the
// step grid (grid.ts), so the same trees open and the same trees stay read-only, each with a one-line reason;
// on top of that every value must be a note (a MIDI number or a name such as c3, see notes.ts). rollToTree writes
// a roll back, and moveNote turns a drag or an arrow key into exactly one operation on the tree. A note can last
// several steps (B-103), written as a weight (c3@2, or c3 _); addNote, deleteNote and resizeNote each turn a click,
// a Delete key or a drag of a note's end into one operation too. Lanes of different step counts (polymeter, B-104)
// share a roll of the least common multiple of their counts, up to ROLL_MAX_STEPS; a note's step and length are
// in those view steps, and an edit keeps every lane's own step count.

import type { Operation } from './ops.ts';
import { cellNode, freshIds, isHeardLane, newLane, outerId, polymeterReason, readLanes, spanOf, wrapLane, type Lane, type LaneCell } from './grid.ts';
import { noteName, noteNumber } from './notes.ts';
import { findNode, type PatternDocument, type PatternNode, type Value } from './tree.ts';

export const ROLL_MAX_STEPS = 64;

/**
 * One note: its value as the code writes it, its MIDI pitch, its first step, how many steps it lasts, and its lane
 * (layer). Steps are the roll's; in polymeter one step of a coarser lane lasts several of them.
 */
export type RollNote = { value: Value; pitch: number; step: number; length: number; lane: number };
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
  const read = readLanes(tree, (steps, counts) => {
    if (steps <= ROLL_MAX_STEPS) return undefined;
    return counts.length > 1 ? polymeterReason(counts, steps, ROLL_MAX_STEPS) : `${steps} steps per cycle; the piano roll shows up to ${ROLL_MAX_STEPS}.`;
  }, ROLL_MAX_STEPS);
  if (!read.ok) return { ok: false, reason: rename(read.reason) };
  const notes: RollNote[] = [];
  const at = new Map<string, Value>();
  for (const [lane, l] of read.lanes.entries()) {
    const unit = spanOf(read.steps, l);
    for (const [own, { value, length: owned = 1 }] of l.cells.entries()) {
      if (value === null) continue;
      const pitch = pitchOf(value);
      if (typeof pitch === 'string') return { ok: false, reason: pitch };
      const [step, length] = [own * unit, owned * unit];
      for (let s = step; s < step + length; s++) {
        const key = `${pitch}:${s}`;
        const other = at.get(key);
        if (other !== undefined) {
          const what = label(other) === label(value) ? `${label(value)} plays twice` : `${label(other)} and ${label(value)} play the same note`;
          return { ok: false, reason: `${what} on step ${s + 1}; the piano roll has one note per pitch and step.` };
        }
        at.set(key, value);
      }
      notes.push({ value, pitch, step, length, lane });
    }
  }
  return { ok: true, roll: { steps: read.steps, notes }, lanes: read.lanes, rootId: read.rootId, stacked: read.stacked };
}

/**
 * A roll as a tree: notes are packed into as few lanes as fit (a note goes to the first lane free for all its
 * steps), one sequence each, stacked when there is more than one; a note of several steps is weighted (c3@2).
 * No notes is a sequence of rests.
 */
export function rollToTree(roll: Roll, id: () => string = freshIds({ id: '', type: 'silence' })): PatternNode {
  const lanes: LaneCell[][] = [];
  const rests = () => Array.from({ length: roll.steps }, (): LaneCell => ({ value: null }));
  for (const note of roll.notes) {
    const length = note.length ?? 1;
    let lane = lanes.find((l) => roomAt(l, note.step, length));
    if (!lane) lanes.push((lane = rests()));
    put(lane, note.step, { value: note.value, length });
  }
  if (lanes.length === 0) lanes.push(rests());
  const seqs = lanes.map((l) => seqNode(l, id(), id));
  return seqs.length === 1 ? seqs[0] : { id: id(), type: 'stack', children: seqs };
}

/** `pitch` written the way `like` is written: a number stays a number, a name a name (with flats if it had one). */
export function valueAt(like: Value, pitch: number): Value {
  if (typeof like === 'number') return pitch;
  return noteName(pitch, /^[a-g][bf]/i.test(like));
}

const span = (c: LaneCell) => c.length ?? 1;
const isFree = (c: LaneCell | undefined) => !!c && c.value === null && !c.tie;
const sameCell = (a: LaneCell, b: LaneCell) =>
  a.value === b.value && a.nodeId === b.nodeId && a.degrade?.id === b.degrade?.id && span(a) === span(b) && !a.tie === !b.tie;
/** Whether `cells` has rests on the `length` steps from `step`. */
const roomAt = (cells: LaneCell[], step: number, length: number) =>
  Array.from({ length }, (_, i) => cells[step + i]).every(isFree);
/** Writes the note `cell` at `step` of `cells`, its later steps as ties. */
function put(cells: LaneCell[], step: number, cell: LaneCell) {
  const length = span(cell);
  cells[step] = length > 1 ? cell : { ...cell, length: undefined };
  for (let i = 1; i < length; i++) cells[step + i] = { value: null, tie: true };
}
/** Takes the note at `step` out of `cells`: all its steps become rests without a node. */
function lift(cells: LaneCell[], step: number): LaneCell {
  const cell = cells[step];
  for (let i = 0; i < span(cell); i++) cells[step + i] = { value: null };
  return cell;
}

/** A lane as a sequence: a note lasting n steps is one step weighted n, a rest is written one step at a time. */
function seqNode(cells: LaneCell[], seqId: string, id: () => string): PatternNode {
  const children: PatternNode[] = [];
  const weights: string[] = [];
  for (const c of cells) {
    if (c.tie) continue;
    children.push(cellNode(c, c.nodeId ?? id()));
    weights.push(c.value === null ? '1' : String(span(c)));
  }
  return weights.some((w) => w !== '1') ? { id: seqId, type: 'seq', children, weights } : { id: seqId, type: 'seq', children };
}

type Shown = Extract<RollView, { ok: true }>;

/** Why a note of `pitch` cannot last the `length` steps from `step`, or undefined; `self` is the note that moves. */
function misfit(view: Shown, pitch: number, step: number, length: number, self?: RollNote): string | undefined {
  const { steps, notes } = view.roll;
  if (!Number.isInteger(step) || step < 0 || step >= steps)
    return `The cycle has steps 1 to ${steps}; a note cannot move to step ${step + 1}.`;
  if (!Number.isInteger(length) || length < 1) return 'A note lasts at least one step.';
  if (step + length > steps)
    return `The cycle ends after step ${steps}; a note of ${length} steps cannot start on step ${step + 1}.`;
  if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127)
    return 'Notes go from MIDI 0 to 127; the note cannot move further.';
  const other = notes.find((n) => n !== self && n.pitch === pitch && n.step < step + length && step < n.step + n.length);
  if (other) return `${noteName(pitch)} already plays on step ${Math.max(other.step, step) + 1}.`;
  return undefined;
}

/**
 * Takes the note `cell` out of its lane (`from`, unless it is new) and puts it at `step` in the first lane of
 * `steps` steps with room for it, its own lane first, else in a new lane. Steps here are the lane's own. The note
 * keeps its node id; the rest it lands on gives its id to the step the note left.
 */
function relocate(
  after: LaneCell[][],
  cell: LaneCell,
  step: number,
  steps: number,
  from?: { lane: number; step: number },
  allowed: (lane: number) => boolean = () => true,
) {
  if (from) lift(after[from.lane], from.step);
  const order = from ? [from.lane, ...after.keys()].filter((l, i) => i === 0 || l !== from.lane) : [...after.keys()];
  let target = order.find((l) => after[l].length === steps && allowed(l) && roomAt(after[l], step, span(cell)));
  if (target === undefined) {
    after.push(Array.from({ length: steps }, () => ({ value: null })));
    target = after.length - 1;
  }
  const rest = after[target][step];
  put(after[target], step, cell);
  if (!from) return;
  const left = after[from.lane][from.step];
  if (isFree(left) && left.nodeId === undefined) after[from.lane][from.step] = { value: null, nodeId: rest.nodeId, degrade: rest.degrade };
}

/**
 * The one operation that turns the lanes of `view` into `after`. One changed lane is replaced on its own, or just
 * its changed step when that is all; a new lane on its own is inserted into the stack; anything else replaces the
 * whole stack. With `drop`, a lane left with only rests is deleted from the stack; with `solo`, a new lane is soloed
 * when another one is (B-177).
 */
function operation(root: PatternNode, view: Shown, after: LaneCell[][], drop = false, solo = false): Operation {
  const id = freshIds(root);
  const before = view.lanes.map((l) => l.cells);
  const laneNode = (cells: LaneCell[], laneId?: string) => seqNode(cells, laneId ?? id(), id);
  /** A lane as a sequence, inside the ? and the mixer nodes on the whole lane when it has them (B-136, B-172). */
  const wrapped = (cells: LaneCell[], lane?: Lane): PatternNode => {
    const seq = laneNode(cells, lane?.id);
    return lane ? wrapLane(lane, seq) : seq;
  };
  const changed = before.flatMap((cells, l) => (cells.every((c, i) => sameCell(c, after[l][i])) ? [] : [l]));

  if (after.length === before.length && changed.length === 1) {
    const l = changed[0];
    const lane = view.lanes[l];
    if (drop && view.stacked && view.lanes.length > 1 && after[l].every((c) => c.value === null)) return { op: 'delete', id: outerId(lane) };
    const node = findNode(root, lane.id)!;
    const cells = before[l].flatMap((c, i) => (sameCell(c, after[l][i]) ? [] : [i]));
    const [was, now] = [before[l][cells[0]], after[l][cells[0]]];
    if (node.type === 'atom' && now.value !== null) return { op: 'set-param', id: node.id, param: 'value', value: now.value };
    if (lane.kind === 'seq' && cells.length === 1 && span(was) === span(now) && !was.tie && !now.tie) {
      if (was.value !== null && now.value !== null && now.nodeId === was.nodeId && now.degrade?.id === was.degrade?.id)
        return { op: 'set-param', id: now.nodeId!, param: 'value', value: now.value };
      if (span(now) === 1 && was.nodeId !== undefined && (now.nodeId ?? was.nodeId) === was.nodeId)
        return { op: 'replace', id: was.degrade?.id ?? was.nodeId, node: cellNode(now, was.nodeId) };
    }
    return { op: 'replace', id: lane.id, node: laneNode(after[l], lane.id) };
  }
  if (view.stacked && after.length === before.length + 1 && changed.length === 0)
    return { op: 'insert', parentId: view.rootId, index: before.length, node: newLane(view.lanes, laneNode(after[before.length]), id, solo) };

  const children = after.map((cells, l) => {
    if (l < before.length && !changed.includes(l)) return structuredClone(findNode(root, outerId(view.lanes[l]))!);
    return l < before.length ? wrapped(cells, view.lanes[l]) : newLane(view.lanes, laneNode(cells), id, solo);
  });
  const stack: PatternNode = { id: view.stacked ? view.rootId : id(), type: 'stack', children };
  return { op: 'replace', id: root.id, node: stack };
}

/** Whether lane `lane` (a new one past the view's lanes too) is heard: unmuted, and soloed or no layer is (B-177, B-183). */
const audible = (view: Shown) => (lane: number) => lane >= view.lanes.length || isHeardLane(view.lanes)(view.lanes[lane]);
/** Where a note of lane `lane` may go (B-183): a heard note only to heard lanes, a new one soloed when another is. */
const keepHeard = (view: Shown, lane: number) => {
  const heard = audible(view)(lane);
  return { allowed: heard ? audible(view) : () => true, solo: heard };
};

const copyLanes = (view: Shown) => view.lanes.map((l) => l.cells.map((c) => ({ ...c })));
const noteAt = (view: Shown, from: { lane: number; step: number }) =>
  view.roll.notes.find((n) => n.lane === from.lane && n.step === from.step);
const noNote = (from: { lane: number; step: number }): RollMove =>
  ({ ok: false, reason: `There is no note on step ${from.step + 1} of layer ${from.lane + 1}.` });
/** How many roll steps one step of lane `lane` lasts, and that lane's own step count. */
const unitOf = (view: Shown, lane: number) => {
  const cells = view.lanes[lane].cells.length;
  return { unit: spanOf(view.roll.steps, view.lanes[lane]), cells };
};

/**
 * The one operation that moves the note at (`from.lane`, `from.step`) to `to` (a pitch and a step), with its length.
 * A note keeps its node id. A move in pitch sets the atom's value; a move in time swaps the note with the rest at
 * its new step, in its own lane if that has room, else in another lane, else in a new lane. One changed lane is
 * replaced on its own; a change across lanes replaces the whole stack.
 */
export function moveNote(root: PatternNode, view: Shown, from: { lane: number; step: number }, to: { pitch: number; step: number }): RollMove {
  const note = noteAt(view, from);
  if (!note) return noNote(from);
  if (to.pitch === note.pitch && to.step === note.step) return { ok: false, reason: 'The note is already there.' };
  const reason = misfit(view, to.pitch, to.step, note.length, note);
  if (reason) return { ok: false, reason };
  const { unit, cells } = unitOf(view, from.lane);
  if (to.step % unit !== 0)
    return { ok: false, reason: `Layer ${from.lane + 1} has ${cells} steps per cycle, so its notes start every ${unit} steps; step ${to.step + 1} is not one of them.` };

  const value = to.pitch === note.pitch ? note.value : valueAt(note.value, to.pitch);
  const after = copyLanes(view);
  const own = { lane: from.lane, step: note.step / unit };
  const moved = { ...after[own.lane][own.step], value };
  if (to.step === note.step) after[own.lane][own.step] = moved;
  // A note with a ? takes it along (B-114); a heard note stays heard (B-183).
  const { allowed, solo } = keepHeard(view, from.lane);
  if (to.step !== note.step) relocate(after, moved, to.step / unit, cells, own, allowed);
  return { ok: true, value, op: operation(root, view, after, false, solo) };
}

/**
 * The one operation that makes the note at (`from.lane`, `from.step`) last `length` steps (B-103), written as a
 * weight (c3@2). It grows in its own lane when the steps after it are rests there, else it moves to a lane with
 * room. A note keeps its node id and its ?.
 */
export function resizeNote(root: PatternNode, view: Shown, from: { lane: number; step: number }, length: number): RollMove {
  const note = noteAt(view, from);
  if (!note) return noNote(from);
  if (length === note.length) return { ok: false, reason: `The note already lasts ${length} ${length === 1 ? 'step' : 'steps'}.` };
  const reason = misfit(view, note.pitch, note.step, length, note);
  if (reason) return { ok: false, reason };
  const { unit, cells } = unitOf(view, from.lane);
  if (length % unit !== 0)
    return { ok: false, reason: `Layer ${from.lane + 1} has ${cells} steps per cycle, so its notes last a multiple of ${unit} steps.` };
  const after = copyLanes(view);
  const own = { lane: from.lane, step: note.step / unit };
  const { allowed, solo } = keepHeard(view, from.lane);
  relocate(after, { ...after[own.lane][own.step], length: length / unit }, own.step, cells, own, allowed);
  return { ok: true, value: note.value, op: operation(root, view, after, false, solo) };
}

/**
 * The one operation that adds a note of one lane step of `to.pitch` at `to.step` (B-103), on a rest of the first
 * lane free there (in polymeter, a lane with a step starting there and room for its length), else in a new lane
 * of the roll's steps. It is written like the notes already there: a number if they are numbers, else a name.
 */
export function addNote(root: PatternNode, view: Shown, to: { pitch: number; step: number }): RollMove {
  const like = view.roll.notes[0]?.value;
  const value = like === undefined ? noteName(to.pitch) : valueAt(like, to.pitch);
  const after = copyLanes(view);
  // Under solo and mute (B-177, B-183) a new note goes into a heard lane, else into a new lane (soloed when another is).
  const lane = after.findIndex((cells, l) => {
    const { unit } = unitOf(view, l);
    return audible(view)(l) && to.step % unit === 0 && isFree(cells[to.step / unit]) && !misfit(view, to.pitch, to.step, unit);
  });
  if (lane >= 0) {
    // The note takes the place, and the node id, of the rest (a ? on that rest goes, as in the step grid).
    const at = to.step / unitOf(view, lane).unit;
    const rest = after[lane][at];
    after[lane][at] = { value, nodeId: rest.nodeId };
  } else {
    const reason = misfit(view, to.pitch, to.step, 1);
    if (reason) return { ok: false, reason };
    relocate(after, { value }, to.step, view.roll.steps, undefined, audible(view));
  }
  return { ok: true, value, op: operation(root, view, after, false, true) };
}

/** The one operation that removes the note at (`from.lane`, `from.step`) (B-103): its steps become rests, or its lane goes when nothing else is left in it. */
export function deleteNote(root: PatternNode, view: Shown, from: { lane: number; step: number }): RollMove {
  const note = noteAt(view, from);
  if (!note) return noNote(from);
  const after = copyLanes(view);
  const at = note.step / unitOf(view, from.lane).unit;
  const { nodeId } = after[from.lane][at];
  lift(after[from.lane], at);
  after[from.lane][at] = { value: null, nodeId };
  return { ok: true, value: note.value, op: operation(root, view, after, true) };
}
