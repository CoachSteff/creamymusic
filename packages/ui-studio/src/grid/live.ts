// The code of the active tab and the pattern tree it evaluates to, shared by the code editor, the step grid
// (B-022) and the piano roll (B-023). The editor reports what is typed with setCode. The grid and the roll edit
// through edit(): one B-048 operation through apply(), then the new tree printed back into the code, then the
// playing pattern swapped. An agent run (B-102) edits through replace() inside group(), so its whole change is
// one undo step, and what the user types or clicks during the run stays out of it (B-107).

import { ChangeSet, Text } from '@codemirror/state'
import { apply, makeDocument, type Operation, type PatternNode } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { evaluate, type Evaluation } from '../transport/evaluate.ts'
import type { NoteSource } from '../transport/transport.ts'

export type LiveSnapshot = {
  code: string
  evaluation: Evaluation
  /** Who made this snapshot: typing (or a tab switch, an undo), a step grid, piano roll or arpeggiator edit, or the agent. */
  source: 'code' | 'grid' | 'roll' | 'arp' | 'agent'
}

export type LiveEdit = { code: string; node: PatternNode; offset: number }

/**
 * How a write lands in the editor's undo history. 'step': one undo step of its own. 'none': not in the history
 * at all (the agent's steps inside a group). 'agent': one undo step of its own with userEvent input.agent (the
 * agent run's net change, written when the group ends).
 */
export type WriteHistory = 'step' | 'none' | 'agent'

const text = (code: string) => Text.of(code.split('\n'))

/** The change from `a` to `b` as one replaced stretch (the common start and end kept). */
function diff(a: string, b: string): ChangeSet {
  let from = 0
  while (from < a.length && from < b.length && a[from] === b[from]) from++
  let tail = 0
  while (tail < a.length - from && tail < b.length - from && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  return ChangeSet.of({ from, to: a.length - tail, insert: b.slice(from, b.length - tail) }, a.length)
}

/** The transport, as the live panel lends it to the agent's StudioHost (B-102). */
export type LiveControls = {
  play(): void | Promise<void>
  stop(): void
  getTempo(): number
  setTempo(cps: number): void
  listSamples(): Promise<{ name: string; variants: number }[]>
}

/** The keyboard panel's line to the transport (B-078), lent by the live panel. */
export type LiveKeys = {
  noteOn(id: string, note: number, instrument: string, source: NoteSource, velocity?: number): void
  noteOff(id: string): void
  /** The MIDI notes the playing pattern sounds now, following the audible time. */
  soundingNotes(): number[]
  listSamples(): Promise<{ name: string; variants: number }[]>
}

export class LiveCode {
  private snap: LiveSnapshot
  private readonly listeners = new Set<() => void>()
  /** Every operation edit() applied by the grid or the roll, oldest first (read by the e2e tests through __creamDebug.gridOps). */
  readonly applied: Operation[] = []
  /** Writes new code into the active editor tab, by default as one undo step; set by the editor. */
  write?: (code: string, history?: WriteHistory) => void
  /** Called after each grid edit with the new tree, so a playing pattern can be swapped; set by the live panel. */
  onEdit?: (edit: LiveEdit) => void
  /** Play, stop, tempo and the sample list; set by the live panel. */
  controls?: LiveControls
  /** Live notes and the sounding notes; set by the live panel. */
  keys?: LiveKeys
  /**
   * While a group is open: the change that takes the current code back to it without the agent's edits, keeping
   * every user edit made since the group began.
   */
  private revert: ChangeSet | undefined

  constructor(code = '') {
    this.snap = { code, evaluation: evaluate(code), source: 'code' }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  snapshot = () => this.snap

  setCode(code: string) {
    if (code === this.snap.code) return
    if (this.revert) this.revert = this.revert.map(diff(this.snap.code, code))
    this.snap = { code, evaluation: evaluate(code), source: 'code' }
    this.emit()
  }

  /** Applies one operation to the current tree and writes the result back. Throws if the code does not evaluate. */
  edit(op: Operation, source: 'grid' | 'roll' | 'arp' = 'grid') {
    const { evaluation } = this.snap
    if (!evaluation.ok) throw new Error('The code does not evaluate, so the grid cannot edit it')
    const doc = apply(makeDocument(evaluation.node), op)
    this.applied.push(op)
    this.replace(doc.root, source)
  }

  /**
   * Makes `root` the pattern: prints it into the code in place of the mini-notation, writes that to the editor
   * and swaps a playing pattern. Throws if the current code does not evaluate, since then there is no place to
   * print into.
   */
  replace(root: PatternNode, source: LiveSnapshot['source']) {
    const { code, evaluation } = this.snap
    if (!evaluation.ok) throw new Error(`the code does not evaluate (line ${evaluation.line}, column ${evaluation.column}: ${evaluation.reason})`)
    // A top-level stack is written one row per line, lined up after the opening quote.
    const printed = printMini(root, { layerSeparator: code[evaluation.offset - 1] === '"' ? ',\n ' : ',\n' })
    const next = code.slice(0, evaluation.offset) + printed.text + code.slice(evaluation.end)
    const end = evaluation.offset + printed.text.length
    const agent = this.revert !== undefined && source === 'agent'
    if (this.revert) {
      const change = diff(code, next)
      // The agent's edit is undone first, then the earlier ones; a user's edit is carried through.
      this.revert = agent ? change.invert(text(code)).compose(this.revert) : this.revert.map(change)
    }
    this.snap = { code: next, evaluation: { ok: true, node: printed.root, offset: evaluation.offset, end }, source }
    this.write?.(next, agent ? 'none' : 'step')
    this.emit()
    this.onEdit?.({ code: next, node: printed.root, offset: evaluation.offset })
  }

  /**
   * Runs `fn` with every agent replace() inside it kept out of the undo history, then writes the agent's net
   * change as one undo step (userEvent input.agent), also when `fn` throws. A single undo then takes away only the
   * agent's change: whatever the user typed or clicked meanwhile is its own undo step and stays. Groups do not nest.
   */
  async group<T>(fn: () => Promise<T>): Promise<T> {
    if (this.revert) throw new Error('an agent run is already editing the code')
    this.revert = ChangeSet.empty(this.snap.code.length)
    try {
      return await fn()
    } finally {
      const revert = this.revert
      this.revert = undefined
      const after = this.snap
      const without = revert.apply(text(after.code)).toString()
      if (after.code !== without && this.write) {
        // Back to the code without the agent's edits, out of the history, then forward as one step. Both land
        // before the next paint; the snapshot (with the agent's node ids) is put back after the editor has echoed
        // the two texts.
        this.write(without, 'none')
        this.write(after.code, 'agent')
        this.snap = after
        this.emit()
      }
    }
  }

  private emit() {
    for (const l of this.listeners) l()
  }
}
