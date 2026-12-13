// B-033: mixer edits through LiveCode change only their own stretch of the code, so muting a track and turning
// mute off gives back the code exactly as it was typed, whatever its layout; every change is one operation.

import { setGain, setMute, setPan, setSolo, stripsOf, type Operation, type PatternNode, type Strip } from '@creamymusic/core'
import { describe, expect, it, vi } from 'vitest'
import { LiveCode } from '../grid/live.ts'
import { gainText, panLabel } from './MixerPanel.tsx'

const tree = (live: LiveCode) => {
  const { evaluation } = live.snapshot()
  if (!evaluation.ok) throw new Error('does not evaluate')
  return evaluation.node
}

/** What one mixer control does: one operation on strip `i` of the current tree. */
function control(live: LiveCode, i: number, make: (root: PatternNode, s: Strip) => Operation | undefined) {
  const root = tree(live)
  const op = make(root, stripsOf(root)[i])
  expect(op).toBeDefined()
  live.edit(op!, 'mixer')
}

const TYPED = [
  '"bd  sd, hh*8 ,  [c3 e3]  g3"',
  '"bd*4, hh*8"',
  '  "<bd sd>  cp,\n   hh?   hh"\n',
  'bd(3,8), [c3,e3]^arp(up,1,8,1/2)',
  '"[bd sd], ~ hh"',
]

describe('mixer edits in the code (B-033)', () => {
  it.each(TYPED)('mute then un-mute gives back the typed code exactly, and solo likewise: %j', (code) => {
    const live = new LiveCode(code)
    const write = vi.fn()
    live.write = write
    for (let i = 0; i < stripsOf(tree(live)).length; i++) {
      control(live, i, (root, s) => setMute(root, s, true))
      expect(live.snapshot().code).not.toBe(code)
      expect(live.snapshot().code).toContain('^mute')
      control(live, i, (root, s) => setMute(root, s, false))
      expect(live.snapshot().code).toBe(code)
      control(live, i, (root, s) => setSolo(root, s, true))
      control(live, i, (root, s) => setSolo(root, s, false))
      expect(live.snapshot().code).toBe(code)
    }
    // One undo step (write 'step') per control change.
    expect(write.mock.calls.every(([, history]) => history === 'step')).toBe(true)
    expect(live.applied).toHaveLength(write.mock.calls.length)
  })

  it('a level or pan change rewrites only that modifier', () => {
    const live = new LiveCode('"bd  sd,   hh*8"')
    control(live, 1, (root, s) => setGain(root, s, '0.5'))
    expect(live.snapshot().code).toBe('"bd  sd,   hh*8^gain(0.5)"')
    control(live, 1, (root, s) => setGain(root, s, '0.25'))
    expect(live.snapshot().code).toBe('"bd  sd,   hh*8^gain(0.25)"')
    control(live, 0, (root, s) => setPan(root, s, '0.3'))
    expect(live.snapshot().code).toBe('"[bd  sd]^pan(0.3),   hh*8^gain(0.25)"')
    control(live, 0, (root, s) => setMute(root, s, true))
    expect(live.snapshot().code).toBe('"[bd  sd]^pan(0.3)^mute,   hh*8^gain(0.25)"')
    control(live, 0, (root, s) => setPan(root, s, '0.75'))
    expect(live.snapshot().code).toBe('"[bd  sd]^pan(0.75)^mute,   hh*8^gain(0.25)"')
    control(live, 0, (root, s) => setMute(root, s, false))
    expect(live.snapshot().code).toBe('"[bd  sd]^pan(0.75),   hh*8^gain(0.25)"')
  })

  it('falls back to printing the tree when a splice would not read back the same', () => {
    // The trailing _ lengthens sd, but lies outside the layer's span, so wrapping that span would change the tree.
    const live = new LiveCode('"bd sd _, hh"')
    control(live, 0, (root, s) => setMute(root, s, true))
    expect(live.snapshot().code).toBe('"[bd sd@2]^mute,\n hh"')
  })

  it('shows levels in dB as four-decimal gains and pan as L, C and R', () => {
    expect(gainText(0)).toBe('1')
    expect(gainText(-6)).toBe('0.5012')
    expect(gainText(-Infinity)).toBe('0')
    expect([0, 0.25, 0.5, 1].map(panLabel)).toEqual(['L100', 'L50', 'C', 'R100'])
  })
})
