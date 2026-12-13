// What the Arrange view (B-035) edits: an arrangement node whose tracks hold clips, each clip a reference to another
// tab's pattern with a start bar and a length in bars (one bar is one cycle). Every edit is exactly one operation:
// placing a clip inserts it into its track (or inserts a new track, or makes the arrangement in an empty tab),
// moving a clip sets its start, and removing one deletes it (with its track when it was the track's last clip).
// query.ts plays the arrangement; the tracks are the mixer's layers (mixer.ts), so ^mute and ^solo work on them.

import { freshIds } from './grid.ts';
import type { Operation } from './ops.ts';
import { trackUnder } from './schema.ts';
import { walk, type ArrangeNode, type ClipNode, type PatternNode, type TrackNode } from './tree.ts';

/** The highest start bar and the longest clip the schema allows. */
export const MAX_BARS = 4096;

export type Placement = {
  /** The tab whose pattern the clip plays: "t2", or "s1/t2". */
  ref: string;
  /** The track index to place it on; the track count (or more) adds a new track. */
  track: number;
  start: number;
  length: number;
};

/** The arrangement `root` is, else undefined. */
export const arrangementOf = (root: PatternNode): ArrangeNode | undefined => (root.type === 'arrange' ? root : undefined);

/** Whether the Arrange view may write an arrangement into this tree: it is one already, or the tab is empty. */
export const canArrange = (root: PatternNode) => root.type === 'arrange' || root.type === 'silence';

/**
 * The one operation that makes an empty tab an empty arrangement (B-194): a replace of its silence with an arrange
 * node that has no tracks yet. Undefined when the tab holds anything else.
 */
export function newArrangement(root: PatternNode): Operation | undefined {
  if (root.type !== 'silence') return undefined;
  return { op: 'replace', id: root.id, node: { id: freshIds(root, 'a')(), type: 'arrange', children: [] } };
}

/** The tracks of an arrangement, in order, each under any strip nodes it has. */
export function tracksOf(arrangement: ArrangeNode): TrackNode[] {
  return arrangement.children.map((c) => trackUnder(c)!);
}

const overlaps = (a: { start: number; length: number }, b: { start: number; length: number }) =>
  a.start < b.start + b.length && b.start < a.start + a.length;

/** Whether `clip` (by start and length) fits on `track` without overlapping a clip other than `except`. */
export function fits(track: TrackNode | undefined, clip: { start: number; length: number }, except?: string): boolean {
  if (!Number.isInteger(clip.start) || !Number.isInteger(clip.length)) return false;
  if (clip.start < 0 || clip.start > MAX_BARS || clip.length < 1 || clip.length > MAX_BARS) return false;
  return !(track?.children ?? []).some((c) => c.id !== except && overlaps(c, clip));
}

/**
 * The one operation that places a clip, or undefined when it does not fit (it overlaps a clip on its track, or its
 * bars are out of range) or `root` is a pattern that is not an arrangement. In an empty tab it makes the
 * arrangement; on a track past the last it adds a track; else it inserts the clip in its track in bar order.
 */
export function placeClip(root: PatternNode, p: Placement): Operation | undefined {
  if (!canArrange(root)) return undefined;
  const id = freshIds(root, 'a');
  const clip: ClipNode = { id: id(), type: 'clip', ref: p.ref, start: p.start, length: p.length };
  const arrangement = arrangementOf(root);
  const tracks = arrangement ? tracksOf(arrangement) : [];
  const track = tracks[p.track];
  if (!fits(track, clip)) return undefined;
  if (!arrangement) {
    const node: ArrangeNode = { id: id(), type: 'arrange', children: [{ id: id(), type: 'track', children: [clip] }] };
    return { op: 'replace', id: root.id, node };
  }
  if (!track) return { op: 'insert', parentId: arrangement.id, index: arrangement.children.length, node: { id: id(), type: 'track', children: [clip] } };
  const index = track.children.filter((c) => c.start < clip.start).length;
  return { op: 'insert', parentId: track.id, index, node: clip };
}

/** The clip with this id in `root`, with its track, or undefined. */
export function findClip(root: PatternNode, id: string): { clip: ClipNode; track: TrackNode } | undefined {
  for (const { node, parent } of walk(root)) {
    if (node.id === id && node.type === 'clip' && parent?.type === 'track') return { clip: node, track: parent };
  }
  return undefined;
}

/** The one operation that moves a clip to start at bar `start`, or undefined when it is there or would not fit. */
export function moveClip(root: PatternNode, id: string, start: number): Operation | undefined {
  const found = findClip(root, id);
  if (!found || found.clip.start === start) return undefined;
  if (!fits(found.track, { start, length: found.clip.length }, id)) return undefined;
  return { op: 'set-param', id, param: 'start', value: start };
}

/**
 * The one operation that removes a clip: a delete, or, for the last clip of its track, a delete of the track (with
 * its strip nodes), or, for the last clip of the arrangement, a replace that leaves the tab empty (a silence).
 */
export function removeClip(root: PatternNode, id: string): Operation | undefined {
  const found = findClip(root, id);
  const arrangement = arrangementOf(root);
  if (!found || !arrangement) return undefined;
  if (found.track.children.length > 1) return { op: 'delete', id };
  const top = arrangement.children.find((c) => trackUnder(c) === found.track)!;
  if (arrangement.children.length > 1) return { op: 'delete', id: top.id };
  return { op: 'replace', id: arrangement.id, node: { id: freshIds(root, 'a')(), type: 'silence' } };
}
