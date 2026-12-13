// What the mixer panel (B-033) edits: one strip per track, a track being one layer of the top-level stack (the
// whole pattern when it is not a stack). A strip's settings are the strip nodes (gain, pan, mute, solo) at the top
// of its layer, and every control change is exactly one operation: set-param on the strip node when there is one,
// else a replace that wraps the layer in a new one. Turning mute or solo off is a replace that unwraps the node,
// so the layer is again exactly the tree it was.

import { freshIds } from './grid.ts';
import type { Operation } from './ops.ts';
import { isStripNode } from './query.ts';
import { parseRational } from './rational.ts';
import { walk, type GainNode, type MuteNode, type PanNode, type PatternNode, type RationalString, type SoloNode } from './tree.ts';

export type Strip = {
  /** 0 for the first layer, in the order of the code. */
  index: number;
  /** The layer's outermost node, the one a new strip node wraps. */
  top: PatternNode;
  /** The layer under its strip nodes: what it plays. */
  body: PatternNode;
  gain?: GainNode;
  pan?: PanNode;
  mute?: MuteNode;
  solo?: SoloNode;
};

/** The layers of `root`: the children of a top-level stack, the tracks of a top-level arrangement (B-035), or `root` alone. */
export const layersOf = (root: PatternNode): PatternNode[] => (root.type === 'stack' || root.type === 'arrange' ? root.children : [root]);

/** One strip per layer of `root`. Of two strip nodes of one kind on a layer, the outer one is the strip's. */
export function stripsOf(root: PatternNode): Strip[] {
  return layersOf(root).map((top, index) => {
    const strip: Strip = { index, top, body: top };
    let n = top;
    for (; isStripNode(n); n = n.child) {
      if (n.type === 'gain') strip.gain ??= n;
      else if (n.type === 'pan') strip.pan ??= n;
      else if (n.type === 'mute') strip.mute ??= n;
      else strip.solo ??= n;
    }
    strip.body = n;
    return strip;
  });
}

/** Which track each node of `root` sounds on, by node id: the index of the layer that holds it. */
export function trackIndex(root: PatternNode): Map<string, number> {
  const out = new Map<string, number>();
  layersOf(root).forEach((layer, i) => {
    for (const { node } of walk(layer)) out.set(node.id, i);
  });
  return out;
}

/** A strip's level as a linear factor (1 when it has no gain node) and its pan (1/2, the centre, when none). */
export const stripGain = (s: Strip) => (s.gain ? parseRational(s.gain.amount).toNumber() : 1);
export const stripPan = (s: Strip) => (s.pan ? parseRational(s.pan.amount).toNumber() : 0.5);

const wrap = (s: Strip, node: PatternNode): Operation => ({ op: 'replace', id: s.top.id, node });

/**
 * The one operation that sets the strip's level to `amount` (a linear factor as an exact rational), or undefined
 * when it already has that level. A strip without a gain node gets one around its layer.
 */
export function setGain(root: PatternNode, s: Strip, amount: RationalString): Operation | undefined {
  const value = parseRational(amount).toString();
  if (s.gain) return parseRational(s.gain.amount).eq(parseRational(value)) ? undefined : { op: 'set-param', id: s.gain.id, param: 'amount', value };
  if (parseRational(value).eq(parseRational('1'))) return undefined;
  return wrap(s, { id: freshIds(root, 'gain')(), type: 'gain', amount: value, child: s.top });
}

/** The one operation that pans the strip to `amount` (0 left to 1 right), or undefined when it is already there. */
export function setPan(root: PatternNode, s: Strip, amount: RationalString): Operation | undefined {
  const value = parseRational(amount).toString();
  if (s.pan) return parseRational(s.pan.amount).eq(parseRational(value)) ? undefined : { op: 'set-param', id: s.pan.id, param: 'amount', value };
  if (parseRational(value).eq(parseRational('1/2'))) return undefined;
  return wrap(s, { id: freshIds(root, 'pan')(), type: 'pan', amount: value, child: s.top });
}

/** Turns mute or solo on (a new node around the layer) or off (the node replaced by what it held). */
function toggle(root: PatternNode, s: Strip, kind: 'mute' | 'solo', on: boolean): Operation | undefined {
  const node = s[kind];
  if (on === !!node) return undefined;
  if (node) return { op: 'replace', id: node.id, node: node.child };
  return wrap(s, { id: freshIds(root, kind)(), type: kind, child: s.top });
}

export const setMute = (root: PatternNode, s: Strip, on: boolean) => toggle(root, s, 'mute', on);
export const setSolo = (root: PatternNode, s: Strip, on: boolean) => toggle(root, s, 'solo', on);
