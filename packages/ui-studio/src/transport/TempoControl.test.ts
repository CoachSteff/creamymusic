import { describe, expect, it } from 'vitest'
import { formatBpm, parseBpm } from './TempoControl.tsx'

describe('parseBpm', () => {
  it('reads a BPM within 12..960 as cps', () => {
    expect(parseBpm('120')).toBe(0.5)
    expect(parseBpm(' 180 ')).toBe(0.75)
    expect(parseBpm('12')).toBe(0.05)
    expect(parseBpm('960')).toBe(4)
    expect(parseBpm('90.5')).toBeCloseTo(90.5 / 240, 12)
  })

  it('refuses zero, negative, non-numbers and values out of range', () => {
    for (const text of ['', '0', '-120', 'abc', 'NaN', 'Infinity', '1e9', '11.9', '961', '120bpm']) expect(parseBpm(text)).toBeUndefined()
  })
})

describe('formatBpm', () => {
  it('shows at most one decimal', () => {
    expect(formatBpm(0.5)).toBe('120')
    expect(formatBpm(1 / 3)).toBe('80')
    expect(formatBpm(0.377)).toBe('90.5')
  })
})
