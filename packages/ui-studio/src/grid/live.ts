// The code of the active tab and the pattern tree it evaluates to, shared by the code editor, the step grid
// (B-022) and the piano roll (B-023). The editor reports what is typed with setCode. The grid and the roll edit
// through edit(): one B-048 operation through apply(), then the new tree printed back into the code, then the
// playing pattern swapped. An agent run (B-102) edits through replace() inside group(), so its whole change is
// one undo step.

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
 * at all (the steps inside a group).
 */
export type WriteHistory = 'step' | 'none'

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
  /** The code when the open group began. */
  private groupStart: string | undefined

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
    this.snap = { code: next, evaluation: { ok: true, node: printed.root, offset: evaluation.offset, end }, source }
    this.write?.(next, this.groupStart === undefined ? 'step' : 'none')
    this.emit()
    this.onEdit?.({ code: next, node: printed.root, offset: evaluation.offset })
  }

  /**
   * Runs `fn` with every replace() inside it kept out of the undo history, then writes the net change as one
   * undo step, so a single undo goes back to the code from before `fn`. Groups do not nest.
   */
  async group<T>(fn: () => Promise<T>): Promise<T> {
    if (this.groupStart !== undefined) throw new Error('an agent run is already editing the code')
    const before = this.snap.code
    this.groupStart = before
    try {
      return await fn()
    } finally {
      this.groupStart = undefined
      const after = this.snap
      if (after.code !== before && this.write) {
        // Back to the start out of the history, then forward as one step. Both land before the next paint; the
        // snapshot (with the agent's node ids) is put back after the editor has echoed the two texts.
        this.write(before, 'none')
        this.write(after.code, 'step')
        this.snap = after
        this.emit()
      }
    }
  }

  private emit() {
    for (const l of this.listeners) l()
  }
}
