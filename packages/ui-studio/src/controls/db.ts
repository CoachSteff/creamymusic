// Pure dB maths for the Knob, Fader and Meter. No DOM, so Vitest runs it in Node.

export function dbToGain(db: number): number {
  return db === -Infinity ? 0 : Math.pow(10, db / 20)
}

export function gainToDb(gain: number): number {
  return gain <= 0 ? -Infinity : 20 * Math.log10(gain)
}

export function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min
  return Math.min(max, Math.max(min, value))
}

// Rounds to the step grid counted from min, so 0.1-dB nudges do not drift.
export function snap(value: number, step: number, min = 0): number {
  const n = Math.round((value - min) / step)
  return Number((min + n * step).toFixed(6))
}

export function formatDb(db: number, digits = 1): string {
  if (db === -Infinity) return '-∞ dB'
  const v = Math.abs(db) < 0.05 ? 0 : db
  return `${v > 0 ? '+' : ''}${v.toFixed(digits)} dB`
}

// Fader taper: dB at each point of travel (0 = bottom, 1 = top). Unity (0 dB) sits at 75% of travel,
// as on most mixing desks; the bottom stop is -Infinity. Between the points the taper is linear in dB.
export const FADER_MAX_DB = 6
export const FADER_FLOOR_DB = -60
const TAPER: ReadonlyArray<readonly [number, number]> = [
  [0.02, -60],
  [0.25, -30],
  [0.5, -12],
  [0.75, 0],
  [1, FADER_MAX_DB],
]

export function faderPosToDb(pos: number): number {
  const p = clamp(pos, 0, 1)
  if (p < TAPER[0][0]) return -Infinity
  for (let i = 1; i < TAPER.length; i++) {
    const [p0, d0] = TAPER[i - 1]
    const [p1, d1] = TAPER[i]
    if (p <= p1) return d0 + ((p - p0) / (p1 - p0)) * (d1 - d0)
  }
  return FADER_MAX_DB
}

export function faderDbToPos(db: number): number {
  if (db === -Infinity || db < FADER_FLOOR_DB) return 0
  const d = clamp(db, FADER_FLOOR_DB, FADER_MAX_DB)
  for (let i = 1; i < TAPER.length; i++) {
    const [p0, d0] = TAPER[i - 1]
    const [p1, d1] = TAPER[i]
    if (d <= d1) return p0 + ((d - d0) / (d1 - d0)) * (p1 - p0)
  }
  return 1
}

// Clamps a fader value: anything below the floor is the -Infinity stop.
export function clampFaderDb(db: number): number {
  if (Number.isNaN(db) || db < FADER_FLOOR_DB) return -Infinity
  return Math.min(FADER_MAX_DB, db)
}

// One keyboard step on the fader. Below the floor is -Infinity; stepping up from there lands on the floor.
export function stepFaderDb(db: number, delta: number): number {
  if (db === -Infinity) return delta > 0 ? FADER_FLOOR_DB : -Infinity
  const next = snap(db + delta, Math.abs(delta) < 1 ? 0.1 : 1, FADER_FLOOR_DB)
  return next < FADER_FLOOR_DB ? -Infinity : Math.min(FADER_MAX_DB, next)
}
