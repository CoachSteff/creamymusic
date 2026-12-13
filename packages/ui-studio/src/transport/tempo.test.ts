import { describe, expect, it } from 'vitest'
import { parseMini } from '@creamymusic/mini'
import type { SoundEvent } from '@creamymusic/audio-engine'
import { MAX_CPS, MIN_CPS } from '@creamymusic/core'
import { Scheduler, validCps } from './scheduler.ts'
import { Transport } from './transport.ts'

// B-106: the transport refuses tempos that are not a positive finite number, and a change while playing
// carries on from the exact cycle position where the next slice starts.

// B-129: only MIN_CPS..MAX_CPS (0.05..4) is playable; Number.MIN_VALUE once gave origin -Infinity and seam NaN.
const BAD = [0, -1, NaN, Infinity, -Infinity, MIN_CPS - 1e-9, MAX_CPS + 1e-9, Number.MIN_VALUE, 1e308]

describe('validCps is exactly MIN_CPS..MAX_CPS', () => {
  it('reads the bounds from core', () => {
    expect([MIN_CPS, MAX_CPS]).toEqual([0.05, 4])
  })
  it('accepts both bounds and refuses just outside them', () => {
    expect(validCps(MIN_CPS)).toBe(true)
    expect(validCps(MAX_CPS)).toBe(true)
    for (const bad of BAD) expect(validCps(bad)).toBe(false)
  })
})

function setup(cps = 1) {
  let now = 0
  const sent: SoundEvent[] = []
  const s = new Scheduler({ now: () => now, send: (e) => sent.push(...e), cps, tick: 1000 })
  return { s, sent, at: (t: number) => { now = t; s.poll() } }
}

describe('Scheduler.setCps refuses invalid tempos', () => {
  for (const playing of [false, true]) {
    for (const bad of BAD) {
      it(`${bad}, ${playing ? 'playing' : 'stopped'}`, () => {
        const { s, sent, at } = setup(1)
        if (playing) {
          s.play(parseMini('bd*4'))
          at(0.45)
        }
        const seam = s.seam
        expect(s.setCps(bad)).toBe(false)
        expect(s.cps).toBe(1)
        expect(s.seam).toBe(seam)
        if (!playing) s.play(parseMini('bd*4'))
        expect(() => at(0.75)).not.toThrow()
        s.stop()
        expect(sent.every((e) => Number.isFinite(e.time))).toBe(true)
        // Still on 1 cps: onsets a quarter of a second apart from the origin at 0.05 s.
        expect(sent.map((e) => e.time)).toEqual([0.05, 0.3, 0.55, 0.8])
      })
    }
  }

  it('accepts a positive finite tempo', () => {
    const { s } = setup(1)
    expect(s.setCps(0.75)).toBe(true)
    expect(s.cps).toBe(0.75)
  })

  it('accepts both bounds while playing, with a finite seam', () => {
    for (const cps of [MIN_CPS, MAX_CPS]) {
      const { s, sent, at } = setup(1)
      s.play(parseMini('bd*4'))
      at(0.45)
      expect(s.setCps(cps)).toBe(true)
      expect(s.cps).toBe(cps)
      expect(Number.isFinite(s.seam)).toBe(true)
      at(0.75)
      s.stop()
      expect(sent.every((e) => Number.isFinite(e.time))).toBe(true)
    }
  })

  it('refuses an invalid tempo in the constructor', () => {
    for (const bad of BAD) expect(() => new Scheduler({ now: () => 0, send: () => {}, cps: bad })).toThrow(RangeError)
  })
})

describe('Scheduler.setCps while playing', () => {
  const cases: [number, number, number][] = [
    [1, 2, 0.45],
    [0.5, 0.7, 0.613],
    [0.7, 0.3, 1.2371],
    [0.37, 3.1, 2.9],
  ]
  for (const [from, to, when] of cases) {
    it(`keeps the cycle position continuous: ${from} to ${to} cps at ${when} s`, () => {
      const { s, sent, at } = setup(from)
      s.play(parseMini('bd*8'))
      for (let t = 0; t <= when; t += 0.025) at(t)
      at(when)
      const seam = s.seam
      const before = s.cycleAt(seam)
      const n = sent.length
      expect(s.setCps(to)).toBe(true)
      // The change takes effect at the seam, the clock time where the next slice starts: the same instant
      // and the same cycle position on either side of it.
      expect(Math.abs(s.seam - seam)).toBeLessThan(1e-9)
      expect(Math.abs(s.cycleAt(seam) - before)).toBeLessThan(1e-9)
      for (let t = when; t <= when + 4 / to + 0.2; t += 0.025) at(t)
      s.stop()
      const times = sent.map((e) => e.time)
      const gaps = times.slice(1).map((t, i) => t - times[i])
      const oldGap = 1 / 8 / from
      const newGap = 1 / 8 / to
      // Before the change the old spacing, from the first event after the seam the new one; the gap across
      // the seam lies between the two, so nothing overlaps and nothing is skipped.
      gaps.slice(0, n - 1).forEach((g) => expect(g).toBeCloseTo(oldGap, 9))
      gaps.slice(n).forEach((g) => expect(g).toBeCloseTo(newGap, 9))
      expect(gaps.length - n).toBeGreaterThanOrEqual(3)
      for (const g of gaps) {
        expect(g).toBeGreaterThanOrEqual(Math.min(oldGap, newGap) - 1e-9)
        expect(g).toBeLessThanOrEqual(Math.max(oldGap, newGap) + 1e-9)
      }
      // Every event after the seam sits exactly where its cycle position says on the new tempo.
      for (const t of times.slice(n)) {
        const c = s.cycleAt(t)
        expect(Math.abs(c * 8 - Math.round(c * 8))).toBeLessThan(1e-9)
      }
    })
  }
})

describe('Transport.setTempo refuses invalid tempos', () => {
  for (const playing of [false, true]) {
    for (const bad of BAD) {
      it(`${bad}, ${playing ? 'playing' : 'stopped'}`, () => {
        const t = new Transport()
        const reported: number[] = []
        t.onCps = (cps) => reported.push(cps)
        let now = 0
        const s = new Scheduler({ now: () => now, send: () => {}, cps: 0.5, tick: 1000 })
        if (playing) {
          // A transport that is playing, without an AudioContext: its scheduler driven by hand.
          ;(t as unknown as { scheduler: Scheduler }).scheduler = s
          s.play(parseMini('bd*4'))
          now = 0.3
          s.poll()
        }
        const seam = s.seam
        expect(t.setTempo(bad)).toBe(false)
        expect(t.tempo).toBe(0.5)
        expect(s.cps).toBe(0.5)
        expect(s.seam).toBe(seam)
        expect(reported).toEqual([])
        now = 0.6
        expect(() => s.poll()).not.toThrow()
        s.stop()
      })
    }
  }

  it('accepts a positive finite tempo and reports it', () => {
    const t = new Transport()
    const reported: number[] = []
    t.onCps = (cps) => reported.push(cps)
    expect(t.setTempo(0.75)).toBe(true)
    expect(t.tempo).toBe(0.75)
    expect(reported).toEqual([0.75])
  })

  it('accepts both bounds', () => {
    const t = new Transport()
    for (const cps of [MIN_CPS, MAX_CPS]) {
      expect(t.setTempo(cps)).toBe(true)
      expect(t.tempo).toBe(cps)
    }
  })
})
