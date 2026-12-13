import { apply, makeDocument, treeToRoll } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { describe, expect, it } from 'vitest'
import { evaluate } from '../transport/evaluate.ts'
import { hasNotes, melodyOp, MELODY_CODE } from './melody.ts'

const tree = (code: string) => {
  const e = evaluate(code)
  if (!e.ok) throw new Error(e.reason)
  return e.node
}

describe('Try a melody (B-218)', () => {
  it('turns an empty tab into a short melody the piano roll shows, in one replace operation', () => {
    const root = tree('')
    const op = melodyOp(root)
    expect(op.op).toBe('replace')
    const next = apply(makeDocument(root), op).root
    expect(printMini(next).text).toBe(MELODY_CODE)
    const roll = treeToRoll(next)
    expect(roll.ok && roll.roll.notes.map((n) => n.value)).toEqual(MELODY_CODE.split(' '))
  })

  it('reads the melody back from its own code', () => {
    expect(hasNotes(tree(MELODY_CODE))).toBe(true)
  })

  it('tells code of sounds only, or no code at all, from code with notes', () => {
    expect(hasNotes(tree('"bd hh sd hh"'))).toBe(false)
    expect(hasNotes(tree('"bd*4, [~ hh]*2"'))).toBe(false)
    expect(hasNotes(tree(''))).toBe(false)
    expect(hasNotes(tree('"~ ~"'))).toBe(false)
    expect(hasNotes(tree('"c3 bd e3 g3"'))).toBe(true)
    expect(hasNotes(tree('"bd, <c3 e3>"'))).toBe(true)
    expect(hasNotes(tree('"60 64"'))).toBe(true)
  })
})
