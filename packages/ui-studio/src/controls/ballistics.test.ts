import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOLD_MS, createBallistics, meterDbToPos, meterZone } from './ballistics.ts'

describe('meter ballistics on a fake clock', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  // Feeds silence at 60 frames per second for ms milliseconds.
  function run(b: ReturnType<typeof createBallistics>, ms: number, input = -Infinity) {
    for (let t = 0; t < ms; t += 16) {
      vi.advanceTimersByTime(16)
      b.update(input)
    }
  }

  it('holds the peak for 1500 ms and then lets it fall', () => {
    const b = createBallistics(() => Date.now())
    b.update(-6)
    expect(b.state.peak).toBe(-6)
    run(b, HOLD_MS - 20)
    expect(b.state.peak).toBe(-6)
    expect(b.state.level).toBeLessThan(-6)
    run(b, 200)
    expect(b.state.peak).toBeLessThan(-6)
    const falling = b.state.peak
    run(b, 500)
    expect(b.state.peak).toBeLessThan(falling)
  })

  it('a new higher peak restarts the hold', () => {
    const b = createBallistics(() => Date.now())
    b.update(-12)
    run(b, 1000)
    b.update(-3)
    run(b, 1400)
    expect(b.state.peak).toBe(-3)
  })

  it('latches clip at 0 dBFS until reset', () => {
    const b = createBallistics(() => Date.now())
    b.update(0.5)
    run(b, 3000)
    expect(b.state.clipped).toBe(true)
    b.resetClip()
    expect(b.state.clipped).toBe(false)
  })

  it('maps levels to the design zones', () => {
    expect(meterZone(-20)).toBe('safe')
    expect(meterZone(-12)).toBe('warn')
    expect(meterZone(-3)).toBe('warn')
    expect(meterZone(-2)).toBe('hot')
  })
})

describe('meter scale', () => {
  it('shares the fader taper', () => {
    expect(meterDbToPos(0)).toBe(0.75)
    expect(meterDbToPos(-60)).toBe(0)
    expect(meterDbToPos(-Infinity)).toBe(0)
    expect(meterDbToPos(12)).toBe(1)
  })
})
