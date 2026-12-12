import { describe, expect, it } from 'vitest'
import { bpmToCps, cpsToBpm, isValidCps, MAX_CPS, MIN_CPS } from './index.ts'

describe('tempo', () => {
  it('converts at four beats per cycle', () => {
    expect(cpsToBpm(0.5)).toBe(120)
    expect(cpsToBpm(1)).toBe(240)
    expect(bpmToCps(120)).toBe(0.5)
    expect(bpmToCps(cpsToBpm(0.75))).toBe(0.75)
    expect(cpsToBpm(MIN_CPS)).toBe(12)
    expect(cpsToBpm(MAX_CPS)).toBe(960)
  })

  it('accepts the range and refuses zero, negative, non-finite and out-of-range cps', () => {
    for (const cps of [MIN_CPS, 0.5, MAX_CPS, bpmToCps(12), bpmToCps(960)]) expect(isValidCps(cps)).toBe(true)
    for (const cps of [0, -0, -1, NaN, Infinity, -Infinity, 0.049, 4.001, '0.5', undefined]) expect(isValidCps(cps)).toBe(false)
  })
})
