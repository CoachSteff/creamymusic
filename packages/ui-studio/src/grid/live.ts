// The code of the active tab and the pattern tree it evaluates to, shared by the code editor, the step grid
// (B-022) and the piano roll (B-023). The editor reports what is typed with setCode. The grid and the roll edit
// through edit(): one B-048 operation through apply(), then the new tree printed back into the code, then the
// playing pattern swapped.

import { apply, makeDocument, type Operation, type PatternNode } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { evaluate, type Evaluation } from '../transport/evaluate.ts'

export type LiveSnapshot = {
  code: string
  evaluation: Evaluation
  /** Who made this snapshot: typing (or a tab switch, an undo), a step grid, piano roll or arpeggiator edit. */
  source: 'code' | 'grid' | 'roll' | 'arp'
}

export type LiveEdit = { code: string; node: PatternNode; offset: number }

export class LiveCode {
  private snap: LiveSnapshot
  private readonly listeners = new Set<() => void>()
  /** Every operation edit() applied by the grid or the roll, oldest first (read by the e2e tests through __creamDebug.gridOps). */
  readonly applied: Operation[] = []
  /** Writes new code into the active editor tab as one undo step; set by the editor. */
  write?: (code: string) => void
  /** Called after each grid edit with the new tree, so a playing pattern can be swapped; set by the live panel. */
  onEdit?: (edit: LiveEdit) => void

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
    const { code, evaluation } = this.snap
    if (!evaluation.ok) throw new Error('The code does not evaluate, so the grid cannot edit it')
    const doc = apply(makeDocument(evaluation.node), op)
    this.applied.push(op)
    // A top-level stack is written one row per line, lined up after the opening quote.
    const printed = printMini(doc.root, { layerSeparator: code[evaluation.offset - 1] === '"' ? ',\n ' : ',\n' })
    const next = code.slice(0, evaluation.offset) + printed.text + code.slice(evaluation.end)
    const end = evaluation.offset + printed.text.length
    this.snap = { code: next, evaluation: { ok: true, node: printed.root, offset: evaluation.offset, end }, source }
    this.write?.(next)
    this.emit()
    this.onEdit?.({ code: next, node: printed.root, offset: evaluation.offset })
  }

  private emit() {
    for (const l of this.listeners) l()
  }
}
