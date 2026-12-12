// Which pattern nodes are sounding right now. The scheduler adds a mark per event as it schedules it (on the
// AudioContext clock, up to the look-ahead early); `active(t)` answers for an audible time t, so a token
// lights up when it is heard, not when it is scheduled.

/** `note` is the event's MIDI note when it has one, for the keyboard's sounding keys (B-078). */
export type Mark = { time: number; duration: number; nodeId: string; note?: number }

/** Marks that ended this long before the newest query are dropped. */
const KEEP = 2

export class SoundingTimeline {
  private list: Mark[] = []

  add(marks: Mark[]) {
    this.list.push(...marks)
  }

  clear() {
    this.list = []
  }

  /** The node ids whose event covers audible time `t`, each once, in scheduling order. */
  active(t: number): string[] {
    return [...new Set(this.covering(t).map((m) => m.nodeId))]
  }

  /** The MIDI notes (rounded) of the events covering audible time `t`, each once, lowest first. */
  notes(t: number): number[] {
    const notes = new Set<number>()
    for (const m of this.covering(t)) if (m.note !== undefined && Number.isFinite(m.note)) notes.add(Math.round(m.note))
    return [...notes].sort((a, b) => a - b)
  }

  private covering(t: number): Mark[] {
    this.list = this.list.filter((m) => m.time + m.duration > t - KEEP)
    return this.list.filter((m) => m.time <= t && t < m.time + m.duration)
  }

  /** The marks still kept, for tests. */
  marks(): Mark[] {
    return [...this.list]
  }
}

/** The audible time: what the listener hears now, on the currentTime clock. */
export function audibleTime(ctx: AudioContext) {
  return ctx.currentTime - (ctx.baseLatency || 0) - (ctx.outputLatency || 0)
}
