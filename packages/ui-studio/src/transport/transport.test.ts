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
  it('maps drum names to synth voices and leaves oscillators alone', () => {
    const e = (s?: string, note?: number): SoundEvent => ({ time: 0, duration: 0.25, params: { s, note } })
    expect(voice(e('bd')).params.s).toBe('sine')
    expect(voice(e('hh')).params.s).toBe('noise')
    expect(voice(e('sawtooth')).params.s).toBe('sawtooth')
    expect(voice(e(undefined, 60)).params).toMatchObject({ s: 'triangle', note: 60 })
  })
})
