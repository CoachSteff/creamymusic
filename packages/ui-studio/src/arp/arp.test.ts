// B-077: an arp built with the panel's operations plays the same events over 4 cycles as the same arp written in
// the code, and each control is one operation.

import { addArp, parseRational, query, r, type Operation, type PatternNode } from '@creamymusic/core'
import { parseMini } from '@creamymusic/mini'
import { describe, expect, it } from 'vitest'
import { LiveCode } from '../grid/live.ts'
import { evaluate } from '../transport/evaluate.ts'
import { RATES, rateAt, ratePosition } from './rate.ts'

const tree = (live: LiveCode): PatternNode => {
  const { evaluation } = live.snapshot()
  if (!evaluation.ok) throw new Error('does not evaluate')
  return evaluation.node
}
const heard = (node: PatternNode) =>
  query(node, r(0), r(4)).map((e) => `${e.whole.begin}-${e.whole.end} ${e.part.begin}-${e.part.end} ${e.value} ${e.nodeId}`)

describe('the arpeggiator panel edits', () => {
  it('build in the view = write in code, over 4 cycles', () => {
    const live = new LiveCode('"[c,e,g] [d,f,a]"')
    live.edit(addArp(tree(live)), 'arp')
    expect(live.snapshot().code).toBe('"[[c, e, g] [d, f, a]]^arp(up,1,8,1/2)"')
    const id = tree(live).id
    const ops: Operation[] = [
      { op: 'set-param', id, param: 'mode', value: 'down-up' },
      { op: 'set-param', id, param: 'octaves', value: 3 },
      { op: 'set-param', id, param: 'rate', value: '12' },
      { op: 'set-param', id, param: 'gate', value: '3/4' },
    ]
    for (const op of ops) live.edit(op, 'arp')
    expect(live.applied).toHaveLength(5)
    const written = '"[[c, e, g] [d, f, a]]^arp(down-up,3,12,3/4)"'
    expect(live.snapshot().code).toBe(written)
    const typed = evaluate(written)
    if (!typed.ok) throw new Error('the written code does not evaluate')
    expect(heard(tree(live))).toEqual(heard(typed.node))
    expect(heard(typed.node)).toHaveLength(48)
  })
})

// B-115: the rate knob offers musical fractions, and a rate that is not on its list stays as written.
describe('the arp rate knob', () => {
  const FRACTIONS = ['1/4', '1/3', '1/2', '2/3', '3/4', '3/2']

  it('offers the fractions alongside the whole rates 1 to 32, slowest first', () => {
    expect(RATES).toEqual(expect.arrayContaining([...FRACTIONS, '1', '2', '3', '4', '6', '8', '12', '16', '24', '32']))
    const n = RATES.map((x) => parseRational(x).toNumber())
    expect(n).toEqual([...n].sort((a, b) => a - b))
    expect(new Set(n).size).toBe(n.length)
  })

  it.each(FRACTIONS)('picking %s writes one set-param op whose printed code parses back to the same rate', (rate) => {
    const live = new LiveCode('"[c,e,g]^arp(up,2,8,1/2)"')
    const id = tree(live).id
    const picked = rateAt('8', RATES.indexOf(rate as (typeof RATES)[number]))
    expect(picked).toBe(rate)
    live.edit({ op: 'set-param', id, param: 'rate', value: picked! }, 'arp')
    expect(live.applied).toEqual([{ op: 'set-param', id, param: 'rate', value: rate }])
    const code = live.snapshot().code
    expect(code).toBe(`"[c, e, g]^arp(up,2,${rate},1/2)"`)
    const back = parseMini(JSON.parse(code))
    expect(back.type === 'arp' && back.rate).toBe(rate)
    expect(ratePosition((back as { rate: string }).rate)).toBe(RATES.indexOf(rate as (typeof RATES)[number]))
  })

  it('a listed rate sits on its step; the same spot writes nothing', () => {
    expect(ratePosition('3/2')).toBe(RATES.indexOf('3/2'))
    expect(rateAt('3/2', RATES.indexOf('3/2'))).toBeNull()
    expect(rateAt('3/2', RATES.indexOf('3/2') + 1)).toBe('2')
    expect(rateAt('3/2', RATES.indexOf('3/2') - 1)).toBe('1')
  })

  it('a rate not on the list (5/3) sits between its neighbours, is not rewritten, and moves to a neighbour', () => {
    const pos = ratePosition('5/3')
    expect(pos).toBe(RATES.indexOf('3/2') + 0.5)
    expect(rateAt('5/3', pos)).toBeNull()
    // The arrow keys move one step from there: up to 2, down to 3/2.
    expect(rateAt('5/3', pos + 1)).toBe('2')
    expect(rateAt('5/3', pos - 1)).toBe('3/2')
    // A small drag picks the neighbour in its direction.
    expect(rateAt('5/3', pos + 0.1)).toBe('2')
    expect(rateAt('5/3', pos - 0.1)).toBe('3/2')
    // Home and End.
    expect(rateAt('5/3', 0)).toBe('1/4')
    expect(rateAt('5/3', RATES.length - 1)).toBe('32')
  })

  it('a rate beyond either end of the list stays until moved inwards', () => {
    const last = RATES.length - 1
    expect(ratePosition('48')).toBe(last)
    expect(rateAt('48', last)).toBeNull()
    expect(rateAt('48', last - 1)).toBe('32')
    expect(ratePosition('1/8')).toBe(0)
    expect(rateAt('1/8', 0)).toBeNull()
    expect(rateAt('1/8', 1)).toBe('1/4')
  })
})
