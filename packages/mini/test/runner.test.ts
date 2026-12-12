// Proves the runner's comparison logic with a tiny local stub parser, independent of the real one.
import { describe, expect, it } from 'vitest'
import type { PatternNode } from '@creamymusic/core'
import { check, eventsOf, FILES, findParser, type Case, type Triple } from './behaviour.ts'

// Handles only space-separated words and ~, which is all the plain sequence cases need.
let n = 0
const stub = (src: string): PatternNode => ({
  id: `s${n++}`,
  type: 'seq',
  children: src.trim().split(/\s+/).map((w) => w === '~' ? { id: `s${n++}`, type: 'silence' } : { id: `s${n++}`, type: 'atom', value: w }),
})
const reversed = (src: string) => stub(src.trim().split(/\s+/).reverse().join(' '))
const plain = FILES.flatMap((f) => f.cases).filter((c) => c.events && /^[a-z0-9~ ]+$/i.test(c.src))

describe('behaviour runner', () => {
  it('finds no parser in a module without one, so the cases skip', () => {
    expect(findParser({ name: 'x' })).toBeUndefined()
    expect(findParser({ parse: stub })).toBe(stub)
  })

  it('passes cases a correct stub parses', () => {
    expect(plain.length).toBeGreaterThanOrEqual(5)
    for (const c of plain) expect(check(c, eventsOf(stub(c.src))), c.id).toEqual([])
  })

  it('fails cases a wrong stub parses', () => {
    const asymmetric = plain.filter((c) => new Set(c.src.split(/\s+/)).size > 1)
    expect(asymmetric.length).toBeGreaterThan(0)
    for (const c of asymmetric) expect(check(c, eventsOf(reversed(c.src))), c.id).not.toEqual([])
  })

  it('compares fractions by value, not by spelling', () => {
    const c: Case = { id: 't', src: 'x', cite: '', events: [['0', '2/4', 'a']] }
    expect(check(c, [['0', '1/2', 'a']])).toEqual([])
    expect(check(c, [['0', '1/3', 'a']])).not.toEqual([])
  })

  it('checks ? cases without depending on a seed', () => {
    const c: Case = {
      id: 't', src: 'x?', cite: '',
      always: [['1/2', '1', 'sd']], maybe: [['0', '1/2', 'bd']], count: [1, 2],
    }
    const sd: Triple = ['1/2', '1', 'sd']
    expect(check(c, [sd])).toEqual([])
    expect(check(c, [['0', '1/2', 'bd'], sd])).toEqual([])
    expect(check(c, [['0', '1/2', 'bd']])).toEqual(['missing event 1/2 1 sd'])
    expect(check(c, [sd, ['0', '1/4', 'bd']])).toEqual(['unexpected event 0 1/4 bd'])
  })
})
