import { treeToRoll } from '@creamymusic/core'
import { describe, expect, it } from 'vitest'
import { STARTER_TABS } from '../library/starter.ts'
import { evaluate } from '../transport/evaluate.ts'
import { rowNamer } from './names.ts'

const notes = (code: string) => {
  const e = evaluate(code)
  if (!e.ok) throw new Error(e.reason)
  const view = treeToRoll(e.node)
  if (!view.ok) throw new Error(view.reason)
  return view.roll.notes
}

describe('piano-roll row names (B-235)', () => {
  it("names the starter Melody's black keys as the code writes them: eb5 and bb4", () => {
    const name = rowNamer(notes(STARTER_TABS.find((t) => t.name === 'Melody')!.code))
    expect(name(75)).toBe('eb5')
    expect(name(70)).toBe('bb4')
    expect(name(72)).toBe('c5')
    // A row no note names keeps the default (sharp) name.
    expect(name(73)).toBe('c#5')
  })

  it('keeps sharps for notes written with sharps', () => {
    const name = rowNamer(notes('"d#5 a#4 cs4"'))
    expect(name(75)).toBe('d#5')
    expect(name(70)).toBe('a#4')
    expect(name(61)).toBe('c#4')
  })

  it('reads f as a flat and s as a sharp, and MIDI numbers fall back to the default', () => {
    const name = rowNamer(notes('"ef4 gs4 70"'))
    expect(name(63)).toBe('eb4')
    expect(name(68)).toBe('g#4')
    expect(name(70)).toBe('a#4')
  })

  it('names a pitch written both ways by the spelling written more often', () => {
    expect(rowNamer(notes('"eb4 d#4 eb4 ~"'))(63)).toBe('eb4')
    expect(rowNamer(notes('"eb4 d#4 d#4 ~"'))(63)).toBe('d#4')
  })
})
