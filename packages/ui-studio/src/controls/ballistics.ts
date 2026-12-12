import { faderDbToPos } from './db.ts'

// Meter ballistics, pure: instant attack, a release in dB per second, and a peak hold that waits
// HOLD_MS and then falls. Time comes from an injected clock so tests run on a fake one.

export const HOLD_MS = 1500
export const RELEASE_DB_PER_S = 24
export const PEAK_FALL_DB_PER_S = 12
export const METER_FLOOR_DB = -60

// What a meter reads from: the current level in dBFS (-Infinity for silence). Audio is wired later.
export interface MeterSource {
  read(now: number): number
}

export interface MeterState {
  level: number
  peak: number
  clipped: boolean
}

export interface Ballistics {
  update(inputDb: number): MeterState
  resetClip(): void
  readonly state: MeterState
}

export function createBallistics(clock: () => number = () => performance.now()): Ballistics {
  const state: MeterState = { level: METER_FLOOR_DB, peak: METER_FLOOR_DB, clipped: false }
  let last = clock()
  let peakAt = last
  return {
    state,
    update(inputDb) {
      const now = clock()
      const dt = Math.max(0, now - last) / 1000
      last = now
      const input = Math.max(METER_FLOOR_DB, Number.isNaN(inputDb) ? METER_FLOOR_DB : inputDb)
      state.level = input >= state.level ? input : Math.max(input, state.level - RELEASE_DB_PER_S * dt)
      if (input >= state.peak) {
        state.peak = input
        peakAt = now
      } else if (now - peakAt > HOLD_MS) {
        const fallFor = Math.min(dt, (now - peakAt - HOLD_MS) / 1000)
        state.peak = Math.max(state.level, METER_FLOOR_DB, state.peak - PEAK_FALL_DB_PER_S * fallFor)
      }
      if (input >= 0) state.clipped = true
      return state
    },
    resetClip() {
      state.clipped = false
    },
  }
}

// Zone boundaries from docs/design.md, "Meter colours".
export function meterZone(db: number): 'safe' | 'warn' | 'hot' {
  return db > -3 ? 'hot' : db >= -12 ? 'warn' : 'safe'
}

// Meter scale: the fader's taper, so a meter beside a fader lines up with it (0 dB at 75% of the height).
export function meterDbToPos(db: number): number {
  return db <= METER_FLOOR_DB ? 0 : faderDbToPos(db)
}
