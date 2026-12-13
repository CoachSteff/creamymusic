// How a LiveCode write (B-022, B-102, B-107) lands in a CodeMirror state: only the changed stretch is replaced,
// so the cursor and the sounding highlight stay where they were, and the history kind picks the annotations.

import { isolateHistory } from '@codemirror/commands'
import { Transaction, type Text, type TransactionSpec } from '@codemirror/state'
import type { WriteHistory } from '../grid/live.ts'

/** The transaction that turns `doc` into `code`, or null when they are the same. */
export function writeSpec(doc: Text, code: string, history: WriteHistory = 'step'): TransactionSpec | null {
  const old = doc.toString()
  let from = 0
  while (from < old.length && from < code.length && old[from] === code[from]) from++
  let tail = 0
  while (tail < old.length - from && tail < code.length - from && old[old.length - 1 - tail] === code[code.length - 1 - tail]) tail++
  if (from === old.length && from === code.length) return null
  return {
    changes: { from, to: old.length - tail, insert: code.slice(from, code.length - tail) },
    annotations: history === 'none'
      ? [Transaction.addToHistory.of(false), Transaction.userEvent.of('input.agent')]
      : [isolateHistory.of('full'), Transaction.userEvent.of(history === 'agent' ? 'input.agent' : 'input.grid')],
  }
}
