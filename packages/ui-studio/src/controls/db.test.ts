import { describe, expect, it } from 'vitest'
import {
  FADER_FLOOR_DB, FADER_MAX_DB, clamp, clampFaderDb, dbToGain, faderDbToPos, faderPosToDb, formatDb, gainToDb, stepFaderDb,
} from './db.ts'

describe('dB maths', () => {
  it('converts the reference points', () => {
    expect(dbToGain(0)).toBe(1)
    expect(dbToGain(-6.0206)).toBeCloseTo(0.5, 6)
    expect(Math.abs(dbToGain(-6.0206) - 0.5)).toBeLessThan(1e-6)
    expect(gainToDb(0)).toBe(-Infinity)
    expect(dbToGain(-Infinity)).toBe(0)
    expect(gainToDb(1)).toBe(0)
  })

  it('round-trips 61 values from -60 to +6 dB', () => {
    const values = Array.from({ length: 61 }, (_, i) => -60 + (i * 66) / 60)
    expect(values).toHaveLength(61)
    expect(values[0]).toBe(-60)
    expect(values[60]).toBeCloseTo(6, 12)
    for (const db of values) {
      expect(gainToDb(dbToGain(db))).toBeCloseTo(db, 9)
      expect(faderPosToDb(faderDbToPos(db))).toBeCloseTo(db, 9)
    }
  })

  it('clamps values to the control range', () => {
    expect(clamp(30, -24, 24)).toBe(24)
    expect(clamp(-30, -24, 24)).toBe(-24)
    expect(clamp(Number.NaN, -24, 24)).toBe(-24)
    expect(clampFaderDb(12)).toBe(FADER_MAX_DB)
    expect(clampFaderDb(-80)).toBe(-Infinity)
    expect(faderDbToPos(12)).toBe(1)
    expect(faderPosToDb(2)).toBe(FADER_MAX_DB)
    expect(faderPosToDb(-1)).toBe(-Infinity)
  })

  it('puts unity at 75% of fader travel and -Infinity at the bottom', () => {
    expect(faderDbToPos(0)).toBe(0.75)
    expect(faderPosToDb(0)).toBe(-Infinity)
    expect(faderDbToPos(-Infinity)).toBe(0)
  })

  it('steps the fader through the floor to -Infinity and back', () => {
    expect(stepFaderDb(0, -1)).toBe(-1)
    expect(stepFaderDb(0, 0.1)).toBe(0.1)
    expect(stepFaderDb(FADER_FLOOR_DB, -1)).toBe(-Infinity)
    expect(stepFaderDb(-Infinity, 1)).toBe(FADER_FLOOR_DB)
    expect(stepFaderDb(FADER_MAX_DB, 1)).toBe(FADER_MAX_DB)
  })

  it('formats with a unit', () => {
    expect(formatDb(-6)).toBe('-6.0 dB')
    expect(formatDb(3)).toBe('+3.0 dB')
    expect(formatDb(-0.01)).toBe('0.0 dB')
    expect(formatDb(-Infinity)).toBe('-∞ dB')
  })
})
