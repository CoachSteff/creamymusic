// The look-ahead scheduler: every `tick` seconds it queries the pattern for the next slice of time, up to
// `lookahead` seconds past the clock, and hands the events on with their start times on the same clock.
// Cycle positions are exact Rationals at millisecond-of-cycle resolution, so slices abut without gaps.

import { query, r, type PatternNode, type Rational } from '@creamymusic/core'
import { soundEvents, type SoundEvent } from '@creamymusic/audio-engine'

export type SchedulerOptions = {
  /** The clock in seconds (AudioContext.currentTime in the studio). */
  now: () => number
  /** Receives events whose `time` is on the clock above. */
  send: (events: SoundEvent[]) => void
  cps?: number
  lookahead?: number
  tick?: number
}

const RES = 1000n

export class Scheduler {
  private readonly opts: Required<SchedulerOptions>
  private pattern: PatternNode | undefined
  private origin = 0
  private cursor: Rational = r(0)
  private timer: ReturnType<typeof setInterval> | undefined
  /** Events handed on since the scheduler was made. */
  scheduled = 0

  constructor(opts: SchedulerOptions) {
    this.opts = { cps: 0.5, lookahead: 0.1, tick: 0.025, ...opts }
  }

  get playing() {
    return this.timer !== undefined
  }

  get cps() {
    return this.opts.cps
  }

  /** Swaps the pattern; when stopped, starts from cycle 0 a short moment from now. */
  play(pattern: PatternNode) {
    this.pattern = pattern
    if (this.playing) return
    this.origin = this.opts.now() + 0.05
    this.cursor = r(0)
    this.poll()
    this.timer = setInterval(() => this.poll(), this.opts.tick * 1000)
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
    const events = soundEvents(query(this.pattern, this.cursor, end), cps)
    this.cursor = end
    if (events.length === 0) return
    this.scheduled += events.length
    this.opts.send(events.map((e) => ({ ...e, time: this.origin + e.time })))
  }
}
