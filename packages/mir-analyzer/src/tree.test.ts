import { describe, expect, it } from 'vitest'
import { makeDocument, r } from '@creamymusic/core'
import { parseDocument } from '@creamymusic/mini'
import { analyseTree, findKey, MAJOR_SCALE, MINOR_SCALE, name } from './index.ts'

const NAMES = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b']
const noteName = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}`

// One cycle of mini-notation written from the scale definition: degrees 1 to 8 upwards, the tonic held three
// steps, the third and the fifth two steps each (the tonic triad that a tune leans on).
function scalePattern(tonic: number, steps: readonly number[]): string {
  const base = 60 + tonic
  const degrees = [...steps, 12]
  const weight = (i: number) => (i === 0 || i === 7 ? 3 : i === 2 || i === 4 ? 2 : 1)
  return degrees.map((s, i) => `${noteName(base + s)}@${weight(i)}`).join(' ')
}

const MAJOR_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']

describe('@creamymusic/mir-analyzer', () => {
  it('exports its package name', () => {
    expect(name).toBe('@creamymusic/mir-analyzer')
  })
})

describe('analyseTree: key', () => {
  const cases = [
    ...MAJOR_NAMES.map((n, tonic) => ({ tonic, mode: 'major' as const, steps: MAJOR_SCALE, expected: `${n} major` })),
    ...MINOR_NAMES.map((n, tonic) => ({ tonic, mode: 'minor' as const, steps: MINOR_SCALE, expected: `${n} minor` })),
  ]
  it.each(cases)('finds $expected', ({ tonic, mode, steps, expected }) => {
    const source = scalePattern(tonic, steps)
    const a = analyseTree(parseDocument(source), { cycles: 2 })
    expect(a.key, source).not.toBeNull()
    expect(a.key!.name, source).toBe(expected)
    expect(a.key!.tonic).toBe(tonic)
    expect(a.key!.mode).toBe(mode)
    expect(a.key!.scale).toEqual(steps.map((s) => (tonic + s) % 12))
  })

  it('gets all 24 keys right', () => {
    const wrong = cases.filter(({ tonic, steps, expected }) =>
      analyseTree(parseDocument(scalePattern(tonic, steps)), { cycles: 1 }).key?.name !== expected)
    expect(wrong.map((c) => c.expected)).toEqual([])
  })

  it('weights pitch classes by duration', () => {
    // c4 held for three quarters, a4 for one: C major, and the distribution shows the 3:1 ratio.
    const a = analyseTree(parseDocument('c4@3 a4'), { cycles: 1 })
    expect(a.pitchClasses[0]).toBeCloseTo(0.75)
    expect(a.pitchClasses[9]).toBeCloseTo(0.25)
  })

  it('returns no key and no register for drums only', () => {
    const a = analyseTree(parseDocument('bd hh sd hh'), { cycles: 1 })
    expect(a.key).toBeNull()
    expect(a.register).toBeNull()
    expect(a.notes).toBe(0)
    expect(a.events).toBe(4)
  })

  it('findKey rejects a distribution that is not 12 long', () => {
    expect(() => findKey([1, 2, 3])).toThrow(RangeError)
  })
})

describe('analyseTree: density, onsets and register', () => {
  it('counts events per cycle', () => {
    expect(analyseTree(parseDocument('bd hh sd hh'), { cycles: 4 }).density).toBe(4)
    expect(analyseTree(parseDocument('bd*8, c3'), { cycles: 2 }).density).toBe(9)
    expect(analyseTree(parseDocument('<bd [sd sd]>'), { cycles: 2 }).density).toBe(1.5)
  })

  it('lists distinct onsets as exact rationals', () => {
    const a = analyseTree(parseDocument('bd(3,8), hh*2'), { cycles: 1 })
    expect(a.onsets.map(String)).toEqual(['0', '3/8', '1/2', '3/4'])
    const t = analyseTree(parseDocument('c3 e3 g3'), { cycles: 2 })
    expect(t.onsets.map(String)).toEqual(['0', '1/3', '2/3', '1', '4/3', '5/3'])
    expect(t.onsets[1].eq(r(1, 3))).toBe(true)
  })

  it('reports lowest, highest and mean MIDI note', () => {
    const a = analyseTree(parseDocument('c3 e3 g3 bd'), { cycles: 1 })
    expect(a.register).toEqual({ lowest: 48, highest: 55, mean: (48 + 52 + 55) / 3 })
    // Numbers are MIDI notes, as the audio engine plays them.
    const n = analyseTree(makeDocument({ id: 'a', type: 'atom', value: 72 }), { cycles: 3 })
    expect(n.register).toEqual({ lowest: 72, highest: 72, mean: 72 })
    expect(n.density).toBe(1)
  })

  it('rejects a bad cycle count and a bad document', () => {
    expect(() => analyseTree(parseDocument('bd'), { cycles: 0 })).toThrow(RangeError)
    expect(() => analyseTree(parseDocument('bd'), { cycles: 1.5 })).toThrow(RangeError)
    expect(() => analyseTree({ version: 1 }, { cycles: 1 })).toThrow()
  })
})
