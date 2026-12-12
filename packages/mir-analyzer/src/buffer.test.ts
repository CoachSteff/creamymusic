// Synthetic signals only, generated here, so these checks do not move when render levels change.
import { describe, expect, it } from 'vitest'
import { analyseBuffer, BARK_BANDS } from './index.ts'

const SR = 44100

const sine = (freq: number, seconds: number, amp = 1) =>
  Float32Array.from({ length: Math.round(seconds * SR) }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / SR))

function noise(seconds: number, seed = 1): Float32Array {
  let s = seed >>> 0
  return Float32Array.from({ length: Math.round(seconds * SR) }, () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return (s / 2 ** 32) * 2 - 1
  })
}

// Four cascaded one-pole low-pass filters at `cutoff` Hz (24 dB per octave).
function lowPass(x: Float32Array, cutoff: number): Float32Array {
  const a = 1 - Math.exp((-2 * Math.PI * cutoff) / SR)
  let y = x
  for (let k = 0; k < 4; k++) {
    const out = new Float32Array(y.length)
    let z = 0
    for (let i = 0; i < y.length; i++) out[i] = z += a * (y[i] - z)
    y = out
  }
  return y
}

describe('analyseBuffer', () => {
  it('puts the centroid of a 1 kHz sine within 5 % of 1000 Hz', () => {
    const a = analyseBuffer([sine(1000, 1)], SR)
    expect(Math.abs(a.spectralCentroid - 1000) / 1000).toBeLessThan(0.05)
  })

  it('measures a full-scale sine at -3.01 dBFS RMS and 0 dBFS peak', () => {
    const a = analyseBuffer([sine(1000, 1), sine(1000, 1)], SR)
    expect(Math.abs(a.rmsDb - -3.01)).toBeLessThan(0.1)
    expect(a.peakDb).toBeGreaterThan(-0.01)
    expect(a.peak).toBeLessThanOrEqual(1)
  })

  it('gives white noise a higher centroid and rolloff than the same noise low-passed', () => {
    const white = noise(1)
    const w = analyseBuffer([white], SR)
    const l = analyseBuffer([lowPass(white, 1000)], SR)
    expect(w.spectralCentroid).toBeGreaterThan(l.spectralCentroid)
    expect(w.spectralRolloff).toBeGreaterThan(l.spectralRolloff)
  })

  it('returns 24 Bark bands, loudest where the sine is', () => {
    const lo = analyseBuffer([sine(200, 0.5, 0.5)], SR).loudness
    const hi = analyseBuffer([sine(5000, 0.5, 0.5)], SR).loudness
    expect(lo.specific).toHaveLength(BARK_BANDS)
    const loudest = (s: number[]) => s.indexOf(Math.max(...s))
    expect(loudest(lo.specific)).toBeLessThan(loudest(hi.specific))
    expect(lo.total).toBeGreaterThan(0)
  })

  it('scores a louder copy of the same signal louder (relative check)', () => {
    const quiet = analyseBuffer([sine(440, 0.5, 0.1)], SR)
    const loud = analyseBuffer([sine(440, 0.5, 0.4)], SR)
    expect(loud.rmsDb - quiet.rmsDb).toBeCloseTo(20 * Math.log10(4), 3)
    expect(loud.loudness.total).toBeGreaterThan(quiet.loudness.total)
    expect(loud.spectralCentroid).toBeCloseTo(quiet.spectralCentroid, 0)
  })

  it('reports silence as -Infinity dBFS with no spectral frames', () => {
    const a = analyseBuffer([new Float32Array(4096)], SR)
    expect(a.rmsDb).toBe(-Infinity)
    expect(a.analysedFrames).toBe(0)
    expect(a.spectralCentroid).toBe(0)
  })

  it('rejects channels of different lengths', () => {
    expect(() => analyseBuffer([new Float32Array(10), new Float32Array(11)], SR)).toThrow(RangeError)
    expect(() => analyseBuffer([], SR)).toThrow(RangeError)
  })
})
