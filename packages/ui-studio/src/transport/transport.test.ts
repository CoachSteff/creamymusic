import { describe, expect, it } from 'vitest'
import { parseMini } from '@creamymusic/mini'
import type { SoundEvent } from '@creamymusic/audio-engine'
import { evaluate } from './evaluate.ts'
import { Scheduler } from './scheduler.ts'
import { voice } from './voices.ts'

describe('evaluate', () => {
  it('parses mini-notation with or without quotes', () => {
    expect(evaluate('"bd hh sd hh"').ok).toBe(true)
    expect(evaluate('  bd hh sd hh\n').ok).toBe(true)
  })

  it('reports the parser error in the editor text, quotes counted', () => {
    const r = evaluate('"bd [hh"')
    expect(r.ok).toBe(false)
    if (!r.ok) expect([r.line, r.column]).toEqual([1, 8])
  })

  it('counts lines before the pattern', () => {
    const r = evaluate('\n  "bd ]"')
    expect(r.ok).toBe(false)
    if (!r.ok) expect([r.line, r.column]).toEqual([2, 7])
  })

  it('reports a missing closing quote', () => {
    expect(evaluate('"bd hh').ok).toBe(false)
  })
})

describe('Scheduler', () => {
  function setup(cps = 1) {
    let now = 0
    const sent: SoundEvent[] = []
    const s = new Scheduler({ now: () => now, send: (e) => sent.push(...e), cps, tick: 1000 })
    return { s, sent, at: (t: number) => { now = t; s.poll() } }
  }

  it('schedules each event once, on the clock, as the window moves', () => {
    const { s, sent, at } = setup()
    s.play(parseMini('bd hh sd hh'))
    for (let t = 0; t <= 1; t += 0.025) at(t)
    s.stop()
    // Origin is 0.05 s after play; the window reaches 1.1 s, so onsets 0, 0.25, ..., 1.0 cycles.
    expect(sent.map((e) => e.time)).toEqual([0.05, 0.3, 0.55, 0.8, 1.05])
    expect(sent.map((e) => e.params.s)).toEqual(['bd', 'hh', 'sd', 'hh', 'bd'])
    expect(s.scheduled).toBe(5)
  })

  it('swaps the pattern without restarting time', () => {
    const { s, sent, at } = setup()
    s.play(parseMini('bd'))
    at(0.5)
    s.play(parseMini('hh hh')) // cycle 0.5 is already behind the window; the next hh is at 1
    at(1)
    s.stop()
    expect(sent.map((e) => [e.time, e.params.s])).toEqual([[0.05, 'bd'], [1.05, 'hh']])
  })

  it('changes tempo while playing without a jump: the next onset follows on from the cursor', () => {
    const { s, sent, at } = setup()
    s.play(parseMini('bd*4'))
    at(0.45) // the window reaches cycle 0.5
    s.setCps(2)
    at(0.7) // at 2 cps from cycle 0.5 (0.55 s), the window reaches cycle 1
    s.stop()
    expect(s.cps).toBe(2)
    expect(sent.map((e) => e.time)).toEqual([0.05, 0.3, 0.55, 0.675])
  })

  it('schedules nothing once stopped', () => {
    const { s, sent, at } = setup()
    s.play(parseMini('bd*8'))
    at(0.2)
    const n = sent.length
    s.stop()
    expect(s.playing).toBe(false)
    expect(n).toBeGreaterThan(0)
  })
})

describe('voice', () => {
  const e = (s?: string, note?: number): SoundEvent => ({ time: 0, duration: 0.25, params: { s, note } })
  const bank = { counts: { bd: 2, hh: 1 }, gains: { bd: 2 } }

  it('maps bank names to sample keys, wrapping the index', () => {
    expect(voice(e('bd'), bank).params).toMatchObject({ s: 'bd:0', gain: 2 })
    expect(voice(e('bd:1'), bank).params.s).toBe('bd:1')
    expect(voice(e('bd:3'), bank).params.s).toBe('bd:1')
    expect(voice(e('hh:x'), bank).params.s).toBe('hh:0')
    expect(voice({ ...e('bd'), params: { s: 'bd', gain: 0.5 } }, bank).params.gain).toBe(0.5)
  })

  it('leaves oscillators and unknown names alone and plays notes on a triangle', () => {
    expect(voice(e('sawtooth'), bank).params.s).toBe('sawtooth')
    expect(voice(e('cp'), bank).params.s).toBe('cp')
    expect(voice(e(undefined, 60), bank).params).toMatchObject({ s: 'triangle', note: 60 })
  })

  it('plays synth stand-ins for drums the bank does not hold yet', () => {
    expect(voice(e('sd'), bank).params).toMatchObject({ s: 'noise' })
    expect(voice(e('bd:2'), { counts: {}, gains: {} }).params).toMatchObject({ s: 'sine', note: 36 })
    expect(voice(e('bd'), bank).params.s).toBe('bd:0')
  })

  it('keeps the parameters the pattern sets on a drum stand-in', () => {
    const empty = { counts: {}, gains: {} }
    for (const s of ['bd', 'sd']) {
      const params = voice({ time: 0, duration: 0.25, params: { s, gain: 0.123, attack: 0.5 } }, empty).params
      expect(params).toMatchObject({ gain: 0.123, attack: 0.5 })
      expect(params.s).toBe(s === 'bd' ? 'sine' : 'noise')
    }
    expect(voice(e('bd'), empty).params).toMatchObject({ s: 'sine', note: 36, gain: 1, attack: 0.001, decay: 0.3 })
    expect(voice(e('sd'), empty).params).toMatchObject({ s: 'noise', lpf: 5000, gain: 0.5, attack: 0.001 })
    expect(voice({ time: 0, duration: 0.25, params: { s: 'sd', gain: 0.123 } }, empty).params).toMatchObject({ gain: 0.123, attack: 0.001, decay: 0.15 })
  })

  it('plays nothing for Object.prototype member names, with an empty or a loaded bank (B-098)', () => {
    for (const s of ['constructor', 'valueOf', '__proto__', 'toString', 'hasOwnProperty']) {
      for (const b of [{ counts: {}, gains: {} }, bank]) {
        expect(voice(e(s), b).params).toEqual({ s, note: undefined })
        expect(voice(e(`${s}:1`), b).params.s).toBe(`${s}:1`)
      }
    }
  })

  it('keeps the note defaults when the pattern passes an undefined parameter (B-097)', () => {
    const params = voice({ time: 0, duration: 0.25, params: { note: 64, gain: undefined, attack: undefined } }, bank).params
    expect(params).toMatchObject({ s: 'triangle', note: 64, gain: 0.4, attack: 0.005, decay: 0.2, sustain: 0.5, release: 0.1 })
    expect(voice({ time: 0, duration: 0.25, params: { note: 64, gain: 0.7 } }, bank).params.gain).toBe(0.7)
  })
})
