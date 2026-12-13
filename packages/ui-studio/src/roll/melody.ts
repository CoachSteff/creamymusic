// "Try a melody" in the piano roll's empty state (B-218): a short tune the roll can show, written into a tab as one
// replace operation on its tree, the way New arrangement fills its new tab (B-194).

import { freshIds, noteNumber, pitchOf, rollToTree, type Operation, type PatternNode, type Value } from '@creamymusic/core'

/** The tune, one note per eighth of a cycle, as the code writes it. */
export const MELODY_CODE = 'c4 e4 g4 e4 a4 g4 e4 d4'

/** The one operation that makes `root` (the whole tree of a tab) the tune. */
export function melodyOp(root: PatternNode): Operation {
  const values = MELODY_CODE.split(' ')
  const notes = values.map((value, step) => ({ value, pitch: noteNumber(value)!, step, length: 1, lane: 0 }))
  return { op: 'replace', id: root.id, node: rollToTree({ steps: values.length, notes }, freshIds(root, 'm')) }
}

/** The values written in `node` and everything under it. */
function values(node: PatternNode): Value[] {
  if (node.type === 'atom') return [node.value]
  const n = node as { children?: PatternNode[]; child?: PatternNode }
  return [...(n.children ?? []), ...(n.child ? [n.child] : [])].flatMap(values)
}

/** Whether the tree holds any note at all; code of sounds only (bd hh sd hh), or nothing, has none to show. */
export const hasNotes = (root: PatternNode) => values(root).some((v) => typeof pitchOf(v) === 'number')
