// The code of the active tab and the pattern tree it evaluates to, shared by the code editor, the step grid
// (B-022) and the piano roll (B-023). The editor reports what is typed with setCode. The grid and the roll edit
// through edit(): one B-048 operation through apply(), then the new tree printed back into the code, then the
// playing pattern swapped. An agent run (B-102) edits through replace() inside group(), so its whole change is
// one undo step, and what the user types or clicks during the run stays out of it (B-107). A run is bound to the
// tab it started in (B-135): while another tab is shown it keeps editing its own tab, and closing that tab stops it.

import { ChangeSet, Text } from '@codemirror/state'
import { apply, makeDocument, type Operation, type PatternNode } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { evaluate, type Evaluation } from '../transport/evaluate.ts'
import { stripTexts } from '../mixer/text.ts'
import type { SampleEntry } from '@creamymusic/audio-engine/sample-list'
import type { NoteSource } from '../transport/transport.ts'

export type LiveSnapshot = {
  code: string
  evaluation: Evaluation
  /** Who made this snapshot: typing (or a tab switch, an undo), a step grid, piano roll, arpeggiator or mixer edit, or the agent. */
  source: 'code' | 'grid' | 'roll' | 'arp' | 'mixer' | 'arrange' | 'agent'
}

/**
 * An edit of the shown tab's tree. `keep`: the playing pattern stays as it is, as with a tab switch, because the
 * edit only fills a tab that was just opened (New arrangement, B-204).
 */
export type LiveEdit = { code: string; node: PatternNode; offset: number; keep?: boolean }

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
  /**
   * Plays `snap` (an agent run's own tab, B-141), or the shown tab's code when it is left out or is the shown
   * snapshot. A run's tab out of sight plays without changing the shown tab.
   */
  play(snap?: LiveSnapshot): void | Promise<void>
  stop(): void
  getTempo(): number
  setTempo(cps: number): void
  listSamples(): Promise<SampleEntry[]>
}

/** The keyboard panel's line to the transport (B-078), lent by the live panel. */
export type LiveKeys = {
  noteOn(id: string, note: number, instrument: string, source: NoteSource, velocity?: number): void
  noteOff(id: string): void
  /** Calls `listener` when Stop lets go of every held note (B-121); returns the unsubscribe. */
  onStop(listener: () => void): () => void
  /** The MIDI notes the playing pattern sounds now, following the audible time. */
  soundingNotes(): number[]
  listSamples(): Promise<SampleEntry[]>
}

/** The mixer's line to the transport (B-033), lent by the live panel. */
export type LiveMixer = {
  /** Each track's peak absolute sample since the last call, by track index; silent tracks are left out. */
  levels(): Promise<Record<number, number>>
}

/** The Arrange view's line to the song's tabs (B-035), lent by the live panel. */
export type LiveArrange = {
  /** The open song's tabs a clip can play, in tab order, by tab id; the shown tab is left out. */
  sources(): { ref: string; name: string }[]
  /** The name to show on a clip of `ref`: the tab's name, with its song's for another song; undefined when missing. */
  name(ref: string): string | undefined
  /**
   * Opens a new, empty tab named `base` N at the end of the strip and shows it, says `say(name)` in the tab strip's
   * notice, and returns the name; undefined when there is no tab strip (B-194).
   */
  openTab(base: string, say: (name: string) => string): string | undefined
  /** The open song's other tabs that hold an arrangement, in tab order, by tab id (B-227). */
  arrangements(): { ref: string; name: string }[]
  /** Shows the open song's tab `ref` and puts the focus on it in the strip; what plays stays (B-204, B-227). */
  showTab(ref: string): void
}

/** A tree without its ids and spans: equal shapes play and print alike. */
const shape = (node: PatternNode) => JSON.stringify(node, (k, v) => (k === 'id' || k === 'span' ? undefined : v))

/** An open group: the agent run and the tab it is bound to. */
type Run = {
  tab: string | undefined
  /** The code of the run's tab when the group began. */
  before: string
  /**
   * The change that takes the run tab's current code back to it without the agent's edits, keeping every user
   * edit made in that tab since the group began.
   */
  revert: ChangeSet
  /** The run tab's snapshot while another tab is shown; undefined while it is the shown one. */
  parked?: LiveSnapshot
  /** Set when the run's tab or song was closed: why the run cannot go on. */
  lost?: string
  /** Aborted when `lost` is set, so a pending model request is given up at once. */
  stop: AbortController
}

export class LiveCode {
  private snap: LiveSnapshot
  private readonly listeners = new Set<() => void>()
  /** Every operation edit() applied by the grid or the roll, oldest first (read by the e2e tests through __creamDebug.gridOps). */
  readonly applied: Operation[] = []
  /**
   * Writes new code into an editor tab, by default the shown one and as one undo step; set by the editor. A tab
   * that is not shown gets the write in its stored state. Throws if there is no such tab any more.
   */
  write?: (code: string, history?: WriteHistory, tab?: string) => void
  /** Called after each grid edit with the new tree, so a playing pattern can be swapped; set by the live panel. */
  onEdit?: (edit: LiveEdit) => void
  /** Play, stop, tempo and the sample list; set by the live panel. */
  controls?: LiveControls
  /** Live notes and the sounding notes; set by the live panel. */
  keys?: LiveKeys
  /** Track levels for the mixer's meters; set by the live panel. */
  mixer?: LiveMixer
  /** The song's tabs for the Arrange view; set by the live panel. */
  arrange?: LiveArrange
  /** The cycle position heard now while the shown tab's code plays, else undefined (B-104); set by the live panel. */
  playhead?: () => number | undefined
  /** The tab the snapshot belongs to, as the editor names it in setCode; undefined without tabs. */
  private tab: string | undefined
  /** The open group (agent run), if any. */
  private run: Run | undefined

  /**
   * True while an agent run is editing the shown tab (the editor then keeps every change out of its history).
   * While another tab is shown, that tab's edits are ordinary ones.
   */
  get running() {
    return this.run !== undefined && !this.run.parked && !this.run.lost
  }

  /** The open run while it can still edit; a run whose tab or song was closed no longer counts for the editor. */
  private get live() {
    return this.run?.lost ? undefined : this.run
  }

  constructor(code = '') {
    this.snap = { code, evaluation: evaluate(code), source: 'code' }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  snapshot = () => this.snap

  /** The shown tab, as the editor names it in setCode (`${song}/${tab}`); undefined without tabs. */
  get tabKey() {
    return this.tab
  }

  /**
   * The shown tab's code, after typing, an undo or a tab switch. `tab` names the shown tab (left out, it stays
   * the same); a new name is a tab switch. A run's tab stays bound to the run while another tab is shown.
   */
  setCode(code: string, tab: string | undefined = this.tab) {
    const run = this.live
    if (tab !== this.tab) {
      if (run && !run.parked) run.parked = this.snap
      this.tab = tab
      if (run?.parked && run.tab === tab) {
        // Back in the run's tab: its snapshot, with the agent's node ids, is the shown one again.
        const parked = run.parked
        run.parked = undefined
        this.snap = parked
        if (code !== parked.code) this.setCode(code)
        else this.emit()
        return
      }
      this.snap = { code, evaluation: evaluate(code), source: 'code' }
      this.emit()
      return
    }
    if (code === this.snap.code) return
    if (run && !run.parked) run.revert = rebase(run.revert, diff(this.snap.code, code))
    this.snap = { code, evaluation: evaluate(code), source: 'code' }
    this.emit()
  }

  /**
   * The editor closed `tab`. If an agent run is bound to it, the run stops: every later tool call and model
   * request of it fails with this reason. The other tabs are untouched.
   */
  closeTab(tab: string) {
    const run = this.live
    if (run && run.tab === tab) this.lose(run, 'the tab this agent run started in was closed')
  }

  /**
   * Another song opens in place of `song` (the editor names its tabs `${song}/${tab}`). If an agent run is bound
   * to one of them, the run stops at once, as when its tab is closed, and its edits so far are written now, while
   * that song's editor still takes them: two undo steps in the run's tab, as at the end of a run (group), which
   * the song keeps for when it is opened again (B-139).
   */
  closeSong(song: string) {
    const run = this.live
    if (!run || !run.tab?.startsWith(`${song}/`)) return
    this.lose(run, 'the song this agent run started in was closed')
    this.finish(run)
  }

  private lose(run: Run, reason: string) {
    run.lost = reason
    run.stop.abort()
  }

  /** Why the open run cannot go on (its tab or song was closed), or undefined. */
  get stopped() {
    return this.run?.lost
  }

  /** Aborted as soon as the open run cannot go on; undefined outside a run. */
  get stopSignal() {
    return this.run?.stop.signal
  }

  /**
   * The snapshot the open agent run edits: its own tab's, also while another tab is shown. Outside a run, the
   * shown one. Throws once the run's tab is gone.
   */
  runSnapshot = () => {
    if (this.run?.lost) throw new Error(this.run.lost)
    return this.run?.parked ?? this.snap
  }

  /**
   * Applies one operation to the current tree and writes the result back. Throws if the code does not evaluate.
   * With `keep`, a playing pattern is not swapped for the result (B-204).
   */
  edit(op: Operation, source: 'grid' | 'roll' | 'arp' | 'mixer' | 'arrange' = 'grid', { keep = false } = {}) {
    const { code, evaluation } = this.snap
    if (!evaluation.ok) throw new Error('The code does not evaluate, so the grid cannot edit it')
    const doc = apply(makeDocument(evaluation.node), op)
    this.applied.push(op)
    // A mixer edit changes only its own stretch of the code (B-033), so turning mute off gives back the code
    // exactly; the result is kept only if it reads back as the tree the operation made. Not during an agent run,
    // whose undo bookkeeping goes through replace().
    if (source === 'mixer' && !this.live) {
      const mini = code.slice(evaluation.offset, evaluation.end)
      const want = shape(doc.root)
      for (const text of stripTexts(mini, evaluation.node, op)) {
        const next = code.slice(0, evaluation.offset) + text + code.slice(evaluation.end)
        const result = evaluate(next)
        if (!result.ok || shape(result.node) !== want) continue
        this.snap = { code: next, evaluation: result, source }
        this.write?.(next, 'step')
        this.emit()
        this.onEdit?.({ code: next, node: result.node, offset: result.offset, keep })
        return
      }
    }
    this.replace(doc.root, source, keep)
  }

  /**
   * Makes `root` the pattern: prints it into the code in place of the mini-notation, writes that to the editor
   * and swaps a playing pattern. Throws if the current code does not evaluate, since then there is no place to
   * print into.
   */
  replace(root: PatternNode, source: LiveSnapshot['source'], keep = false) {
    if (source === 'agent' && this.run?.lost) throw new Error(this.run.lost)
    const run = this.live
    const agent = run !== undefined && source === 'agent'
    // The agent edits its own tab, shown or not; everything else edits the shown tab.
    const hidden = agent && run.parked !== undefined
    const { code, evaluation } = hidden ? run.parked! : this.snap
    if (!evaluation.ok) throw new Error(`the code does not evaluate (line ${evaluation.line}, column ${evaluation.column}: ${evaluation.reason})`)
    // A top-level stack is written one row per line, lined up after the opening quote.
    const printed = printMini(root, { layerSeparator: code[evaluation.offset - 1] === '"' ? ',\n ' : ',\n' })
    const next = code.slice(0, evaluation.offset) + printed.text + code.slice(evaluation.end)
    const end = evaluation.offset + printed.text.length
    const inRun = agent || (run !== undefined && !run.parked)
    if (inRun) {
      const change = diff(code, next)
      // The agent's edit is undone first, then the earlier ones; a user's edit is carried through.
      run.revert = agent ? change.invert(text(code)).compose(run.revert) : rebase(run.revert, change)
    }
    const snap: LiveSnapshot = { code: next, evaluation: { ok: true, node: printed.root, offset: evaluation.offset, end }, source }
    if (hidden) {
      // Into the run's own tab, out of sight: the shown tab, the panels and the playing pattern stay as they are.
      this.write?.(next, 'none', run.tab)
      run.parked = snap
      return
    }
    this.snap = snap
    this.write?.(next, inRun ? 'none' : 'step')
    this.emit()
    this.onEdit?.({ code: next, node: printed.root, offset: evaluation.offset, keep })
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
    if (this.run) throw new Error('an agent run is already editing the code')
    const before = this.snap.code
    const run: Run = { tab: this.tab, before, revert: ChangeSet.empty(before.length), stop: new AbortController() }
    this.run = run
    try {
      return await fn()
    } finally {
      this.run = undefined
      // A closed tab is not written to: its id may already name a new tab. A closed song was written to as it closed.
      if (!run.lost) this.finish(run)
    }
  }

  /** Writes the run's edits as its two undo steps; the run is over or lost, so the editor keeps them in its history. */
  private finish(run: Run) {
    const { before } = run
    const after = run.parked ?? this.snap
    const user = run.revert.apply(text(after.code)).toString()
    if (after.code === before || !this.write) return
    // Back to the start out of the history, then forward in two steps, all into the run's own tab. In the
    // shown tab they land before the next paint; the snapshot (with the agent's node ids) is put back after
    // the editor has echoed the texts.
    try {
      this.write(before, 'none', run.tab)
      if (user !== before) this.write(user, 'user', run.tab)
      if (after.code !== user) this.write(after.code, 'agent', run.tab)
    } catch {
      // The run's tab is no longer open, so there is nothing to write into.
    }
    if (!run.parked) {
      this.snap = after
      this.emit()
    }
  }

  private emit() {
    for (const l of this.listeners) l()
  }
}
