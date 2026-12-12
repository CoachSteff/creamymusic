// Which pattern nodes are sounding right now. The scheduler adds a mark per event as it schedules it (on the
// AudioContext clock, up to the look-ahead early); `active(t)` answers for an audible time t, so a token
// lights up when it is heard, not when it is scheduled.

export type Mark = { time: number; duration: number; nodeId: string }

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
    this.list = this.list.filter((m) => m.time + m.duration > t - KEEP)
    const ids = new Set<string>()
    for (const m of this.list) if (m.time <= t && t < m.time + m.duration) ids.add(m.nodeId)
    return [...ids]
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
