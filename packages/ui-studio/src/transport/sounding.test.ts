import { describe, expect, it } from 'vitest'
import { parseMini } from '@creamymusic/mini'
import { Scheduler } from './scheduler.ts'
import { SoundingTimeline, type Mark } from './sounding.ts'
import { evaluate } from './evaluate.ts'
import { spanIndex } from '../editor/highlight.ts'

describe('SoundingTimeline', () => {
  const marks: Mark[] = [
    { time: 1, duration: 0.5, nodeId: 'a' },
    { time: 1.5, duration: 0.25, nodeId: 'b' },
    { time: 1.5, duration: 0.25, nodeId: 'c' },
  ]

  it('answers for audible time, so scheduled-early events are not active yet', () => {
    const t = new SoundingTimeline()
    t.add(marks)
    expect(t.active(0.95)).toEqual([])
    expect(t.active(1)).toEqual(['a'])
    expect(t.active(1.49)).toEqual(['a'])
    expect(t.active(1.5)).toEqual(['b', 'c'])
    expect(t.active(1.75)).toEqual([])
  })

  it('clears on stop and drops marks two seconds after they end', () => {
    const t = new SoundingTimeline()
    t.add(marks)
    t.active(3.5)
    expect(t.marks().map((m) => m.nodeId)).toEqual(['b', 'c'])
    t.clear()
    expect(t.active(1)).toEqual([])
  })
})

describe('scheduler marks', () => {
  it('gives each sent event its node id and the same time', () => {
    let now = 0
    const sent: { time: number }[] = []
    const marked: Mark[] = []
    const node = parseMini('c3 [e3 g3]')
    const s = new Scheduler({ now: () => now, send: (e) => sent.push(...e), mark: (m) => marked.push(...m), cps: 1 })
    s.play(node)
    for (now = 0; now < 1.2; now += 0.025) s.poll()
    s.stop()
    const spans = spanIndex(node)
    const text = 'c3 [e3 g3]'
    expect(marked.slice(0, 3).map((m) => text.slice(spans.get(m.nodeId)!.from, spans.get(m.nodeId)!.to)))
      .toEqual(['c3', 'e3', 'g3'])
    expect(marked.map((m) => m.time)).toEqual(sent.map((e) => e.time))
    expect(marked.slice(0, 3).map((m) => m.duration)).toEqual([0.5, 0.25, 0.25])
    expect(marked.slice(0, 3).map((m) => m.note)).toEqual([48, 52, 55])
  })
})

describe('sounding notes (B-078)', () => {
  it('answers with the notes covering audible time, each once, lowest first; drums have none', () => {
    const t = new SoundingTimeline()
    t.add([
      { time: 1, duration: 1, nodeId: 'a', note: 64 },
      { time: 1, duration: 1, nodeId: 'b', note: 60 },
      { time: 1.5, duration: 0.5, nodeId: 'c', note: 64.2 },
      { time: 1, duration: 1, nodeId: 'd' },
    ])
    expect(t.notes(0.5)).toEqual([])
    expect(t.notes(1.2)).toEqual([60, 64])
    expect(t.notes(1.6)).toEqual([60, 64])
    expect(t.active(1.6)).toEqual(['a', 'b', 'c', 'd'])
    expect(t.notes(2)).toEqual([])
  })
})

describe('spanIndex', () => {
  it('shifts spans past the opening quote', () => {
    const code = '  "c3 [e3, g3]"'
    const r = evaluate(code)
    if (!r.ok) throw new Error('parse')
    const tokens = [...spanIndex(r.node, r.offset).values()].map((s) => code.slice(s.from, s.to))
    expect(tokens).toEqual(['c3 [e3, g3]', 'c3', '[e3, g3]', 'e3', 'g3'])
  })
})
