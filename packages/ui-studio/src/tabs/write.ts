// How a LiveCode write (B-022, B-102, B-107) lands in a CodeMirror state: only the changed stretch is replaced,
// so the cursor and the sounding highlight stay where they were, and the history kind picks the annotations.

import { isolateHistory } from '@codemirror/commands'
import { EditorState, Transaction, type Text, type TransactionSpec } from '@codemirror/state'
import type { LiveCode, WriteHistory } from '../grid/live.ts'

const EVENTS: Record<Exclude<WriteHistory, 'none'>, string> = { step: 'input.grid', user: 'input', agent: 'input.agent' }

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
      : [isolateHistory.of('full'), Transaction.userEvent.of(EVENTS[history])],
  }
}

/**
 * While an agent run is editing, the user's typing stays out of the undo history too; the run ends by writing it
 * as one step of its own (LiveCode.group). Undo and redo keep working on the history from before the run.
 */
export const runOutOfHistory = (live: LiveCode) =>
  EditorState.transactionExtender.of((tr) =>
    live.running && tr.docChanged && !tr.isUserEvent('undo') && !tr.isUserEvent('redo')
      ? { annotations: Transaction.addToHistory.of(false) }
      : null)

/**
 * LiveCode's write for the open song's editor: LiveCode names a tab `${song}/${tab}`, since tab ids repeat from
 * song to song. A write named for another song's tab is refused rather than landing in a same-named tab here. An
 * agent run's song is closed (LiveCode.closeSong) before another opens, so this is only a safety net, with the
 * same reason the run is stopped with (B-149).
 */
export function songWrite(song: string, write: (code: string, history?: WriteHistory, tab?: string) => void): NonNullable<LiveCode['write']> {
  const prefix = `${song}/`
  return (code, history, tab) => {
    if (tab !== undefined && !tab.startsWith(prefix)) throw new Error('the song this agent run started in was closed')
    write(code, history, tab?.slice(prefix.length))
  }
}
