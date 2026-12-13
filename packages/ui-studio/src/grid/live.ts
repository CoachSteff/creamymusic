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
 * How a write lands in the editor's undo history. 'step': one undo step of its own (a grid click). 'none': not
 * in the history at all (every write inside a group). 'user' and 'agent': the two undo steps a group ends with,
 * the user's edits made during the run, then the agent's net change (userEvent input.agent).
 */
export type WriteHistory = 'step' | 'none' | 'user' | 'agent'

const text = (code: string) => Text.of(code.split('\n'))

/** The change from `a` to `b` as one replaced stretch (the common start and end kept). */
function diff(a: string, b: string): ChangeSet {
  let from = 0
  while (from < a.length && from < b.length && a[from] === b[from]) from++
  let tail = 0
  while (tail < a.length - from && tail < b.length - from && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  return ChangeSet.of({ from, to: a.length - tail, insert: b.slice(from, b.length - tail) }, a.length)
}

/** Whether two changed ranges of the same text collide: they share text, or one is a point strictly inside the other. */
const collide = (a: number, b: number, c: number, d: number) =>
  (a < d && c < b) || (a === b && c < a && a < d) || (c === d && a < c && c < b)

/**
 * Carries `revert` (the change that takes the code back to it without the agent's edits) through a user's
 * change `user` of the same code. Where the user's change collides with a stretch the agent changed, the user
 * has taken that stretch over: the agent's change there becomes part of the user's text and leaves the agent's
 * undo step, so undoing the agent never brings back text the user removed or wrote over.
 */
function rebase(revert: ChangeSet, user: ChangeSet): ChangeSet {
  const kept: { from: number; to: number; insert: Text }[] = []
  revert.iterChanges((from, to, _f, _t, insert) => {
    let hit = false
    user.iterChangedRanges((c, d) => void (hit ||= collide(from, to, c, d)))
    if (!hit) kept.push({ from, to, insert })
  })
  return ChangeSet.of(kept, revert.length).map(user)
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
  /** The code when the open group began. */
  private before = ''

  /** True while an agent run is editing (the editor then keeps every change out of its history). */
  get running() {
    return this.revert !== undefined
  }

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
    if (this.revert) this.revert = rebase(this.revert, diff(this.snap.code, code))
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
      this.revert = agent ? change.invert(text(code)).compose(this.revert) : rebase(this.revert, change)
    }
    this.snap = { code: next, evaluation: { ok: true, node: printed.root, offset: evaluation.offset, end }, source }
    this.write?.(next, this.revert ? 'none' : 'step')
    this.emit()
    this.onEdit?.({ code: next, node: printed.root, offset: evaluation.offset })
  }

  /**
   * Runs `fn` with every edit inside it kept out of the undo history, the agent's and the user's (the editor
   * holds back typing while `running`), then writes two undo steps, also when `fn` throws: first everything the
   * user typed or clicked during the run, then the agent's net change (userEvent input.agent). One undo then
   * takes away only the agent's change; undoing both returns exactly the code from before the run, and redoing
   * both the code after it. Where the user wrote over or removed what the agent changed, that part counts as the
   * user's (see rebase). Groups do not nest.
   */
  async group<T>(fn: () => Promise<T>): Promise<T> {
    if (this.revert) throw new Error('an agent run is already editing the code')
    this.before = this.snap.code
    this.revert = ChangeSet.empty(this.before.length)
    try {
      return await fn()
    } finally {
      const revert = this.revert
      this.revert = undefined
      const { before } = this
      const after = this.snap
      const user = revert.apply(text(after.code)).toString()
      if (after.code !== before && this.write) {
        // Back to the start out of the history, then forward in two steps. All land before the next paint; the
        // snapshot (with the agent's node ids) is put back after the editor has echoed the texts.
        this.write(before, 'none')
        if (user !== before) this.write(user, 'user')
        if (after.code !== user) this.write(after.code, 'agent')
        this.snap = after
        this.emit()
      }
    }
  }

  private emit() {
    for (const l of this.listeners) l()
  }
}
