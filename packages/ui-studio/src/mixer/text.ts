// The mixer's edits as small changes to the code (B-033). Printing the whole tree again would rewrite the code
// in the printer's layout, so muting a layer and turning mute off would not give back the code as it was typed.
// Instead each strip operation changes only its own stretch: wrapping a layer adds "[", "]" and the modifier
// around it, unwrapping takes them away again, and a new gain or pan rewrites the modifier alone. The caller
// keeps a result only if it parses to the very tree the operation made, and prints the tree otherwise.

import { findNode, findParent, isStripNode, type Operation, type PatternNode } from '@creamymusic/core'
import { stripSuffix } from '@creamymusic/mini'

const grouped = (n: PatternNode) => n.type === 'seq' || n.type === 'stack'

/**
 * The mini-notation `mini` (whose tree, with spans into it, is `root`) after the strip operation `op`, as one or
 * more candidates to try in order. Empty when `op` is not a strip operation or the spans it needs are missing.
 */
export function stripTexts(mini: string, root: PatternNode, op: Operation): string[] {
  const target = findNode(root, op.op === 'replace' || op.op === 'set-param' ? op.id : '')
  if (!target?.span) return []
  const { start, end } = target.span
  const splice = (text: string) => mini.slice(0, start) + text + mini.slice(end)
  const text = (n: PatternNode) => (n.span ? mini.slice(n.span.start, n.span.end) : undefined)

  if (op.op === 'set-param' && isStripNode(target) && op.param === 'amount' && (target.type === 'gain' || target.type === 'pan')) {
    const own = text(target)!
    const at = own.lastIndexOf('^')
    if (at < 0) return []
    return [splice(own.slice(0, at) + stripSuffix({ ...target, amount: op.value as string }))]
  }
  if (op.op !== 'replace') return []

  // Wrapping: a new strip node around the target.
  if (isStripNode(op.node) && op.node.child.id === target.id) {
    const own = text(target)!
    return [splice((grouped(target) ? `[${own}]` : own) + stripSuffix(op.node))]
  }

  // Unwrapping: a strip node replaced by what it holds.
  if (isStripNode(target) && op.node.id === target.child.id) {
    const inner = text(target.child)
    if (inner === undefined) return []
    const parent = findParent(root, target.id)
    const layer = !parent || (parent.type === 'stack' && parent === root)
    if (!grouped(target.child)) return [splice(inner)]
    const bracketed = inner.startsWith('[') && inner.endsWith(']')
    // At the top of a layer the brackets the wrap added come off; deeper down they hold the group together.
    if (layer) return bracketed ? [splice(inner.slice(1, -1)), splice(inner)] : [splice(inner)]
    return bracketed ? [splice(inner)] : [splice(`[${inner}]`)]
  }
  return []
}
