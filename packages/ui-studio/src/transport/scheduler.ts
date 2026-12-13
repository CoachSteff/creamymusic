// The look-ahead scheduler: every `tick` seconds it queries the pattern for the next slice of time, up to
// `lookahead` seconds past the clock, and hands the events on with their start times on the same clock.
// Cycle positions are exact Rationals at millisecond-of-cycle resolution, so slices abut without gaps.

import { isValidCps, onsets, query, r, trackIndex, type PatternNode, type QueryOptions, type Rational } from '@creamymusic/core'
import { soundEvents, type SoundEvent } from '@creamymusic/audio-engine'
import type { Mark } from './sounding.ts'

export type SchedulerOptions = {
  /** The clock in seconds (AudioContext.currentTime in the studio). */
  now: () => number
  /** Receives events whose `time` is on the clock above. */
  send: (events: SoundEvent[]) => void
  /** Receives, for the same events, the pattern node each came from (for the sounding-token highlight). */
  mark?: (marks: Mark[]) => void
  cps?: number
  lookahead?: number
  tick?: number
}

const RES = 1000n

/** A tempo the scheduler can run at: a finite cps within MIN_CPS..MAX_CPS from core/src/tempo.ts (B-129). */
export const validCps = (cps: number) => isValidCps(cps)

export class Scheduler {
  private readonly opts: Required<SchedulerOptions>
  private pattern: PatternNode | undefined
  /** How the pattern's clips find the tabs they play (B-035). */
  private options: QueryOptions = {}
  /** The mixer track of each node of the pattern (B-033), so every event carries its strip's index. */
  private tracks = new Map<string, number>()
  private origin = 0
  private cursor: Rational = r(0)
  private timer: ReturnType<typeof setInterval> | undefined
  /** Events handed on since the scheduler was made. */
  scheduled = 0

  constructor(opts: SchedulerOptions) {
    this.opts = { cps: 0.5, lookahead: 0.1, tick: 0.025, mark: () => {}, ...opts }
    if (!validCps(this.opts.cps)) throw new RangeError(`Not a tempo: ${this.opts.cps} cps`)
  }

  get playing() {
    return this.timer !== undefined
  }

  get cps() {
    return this.opts.cps
  }

  /** Swaps the pattern; when stopped, starts from cycle 0 a short moment from now. `options` resolve its clips. */
  play(pattern: PatternNode, options: QueryOptions = {}) {
    this.pattern = pattern
    this.options = options
    this.tracks = trackIndex(pattern)
    if (this.playing) return
    this.origin = this.opts.now() + 0.05
    this.cursor = r(0)
    this.poll()
    this.timer = setInterval(() => this.poll(), this.opts.tick * 1000)
  }

  /** The clock time where the next slice starts, at the cursor: where a tempo change takes effect. */
  get seam() {
    return this.origin + this.cursor.toNumber() / this.opts.cps
  }

  /** The cycle position at clock time `time` on the current tempo, from the cursor on (tests). */
  cycleAt(time: number) {
    return (time - this.origin) * this.opts.cps
  }

  /**
   * Changes the tempo; refuses (returns false, changes nothing) anything outside MIN_CPS..MAX_CPS. While
   * playing, the clock is re-anchored at the cursor, so the next slice follows on in time.
   */
  setCps(cps: number) {
    if (!validCps(cps)) return false
    const old = this.opts.cps
    if (this.playing) this.origin += this.cursor.toNumber() / old - this.cursor.toNumber() / cps
    this.opts.cps = cps
    return true
  }

  stop() {
    clearInterval(this.timer)
    this.timer = undefined
  }

  /** Schedules everything up to `lookahead` past the clock. Public so tests can drive it by hand. */
  poll() {
    if (!this.pattern) return
    const { cps, lookahead } = this.opts
    const target = (this.opts.now() + lookahead - this.origin) * cps
    const end = r(BigInt(Math.floor(target * Number(RES))), RES)
    if (!this.cursor.lt(end)) return
    const heard = onsets(query(this.pattern, this.cursor, end, this.options))
    const events = soundEvents(heard, cps)
    this.cursor = end
    if (events.length === 0) return
    this.scheduled += events.length
    const timed = events.map((e, i) => {
      const track = this.tracks.get(heard[i].nodeId)
      return { ...e, time: this.origin + e.time, params: track === undefined ? e.params : { ...e.params, track } }
    })
    this.opts.send(timed)
    this.opts.mark(timed.map((e, i) => ({ time: e.time, duration: e.duration, nodeId: heard[i].nodeId, ...(e.params.note === undefined ? {} : { note: e.params.note }) })))
  }
}
