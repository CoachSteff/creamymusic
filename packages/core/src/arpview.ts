// What the arpeggiator panel (B-077) edits: the arp nodes of a tree, and the one operation each control writes.

import type { Operation } from './ops.ts';
import { freshIds } from './grid.ts';
import { walk, type ArpNode, type PatternNode } from './tree.ts';

/** A new arp's settings: eighth-cycle steps, half gate, up over one octave. */
export const ARP_DEFAULTS = { mode: 'up', octaves: 1, rate: '8', gate: '1/2', seed: 0 } as const;

/** The arp nodes of `root`, depth first (the order they appear in the code). */
export const arpsOf = (root: PatternNode): ArpNode[] =>
  [...walk(root)].map(({ node }) => node).filter((n): n is ArpNode => n.type === 'arp');

/** The one operation that puts the whole pattern under a new arp with the default settings. */
export function addArp(root: PatternNode): Operation {
  const node: ArpNode = { id: freshIds(root, 'arp')(), type: 'arp', ...ARP_DEFAULTS, child: root };
  return { op: 'replace', id: root.id, node };
}
