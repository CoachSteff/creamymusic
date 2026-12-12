// B-077: an arp built with the panel's operations plays the same events over 4 cycles as the same arp written in
// the code, and each control is one operation.

import { addArp, query, r, type Operation, type PatternNode } from '@creamymusic/core'
import { describe, expect, it } from 'vitest'
import { LiveCode } from '../grid/live.ts'
import { evaluate } from '../transport/evaluate.ts'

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
