import { describe, expect, it } from 'vitest'
import { describeCapability } from './Capabilities.tsx'

describe('describeCapability', () => {
  it('shows the reason for an unavailable capability, word for word', () => {
    expect(describeCapability('MIDI', { status: 'unavailable', reason: 'MIDI unavailable in this browser' })).toBe(
      'MIDI unavailable in this browser',
    )
  })

  it('names available and permission-needed capabilities', () => {
    expect(describeCapability('MIDI', { status: 'available' })).toBe('MIDI available')
    expect(describeCapability('MIDI', { status: 'permission-needed', reason: 'ask' })).toBe('MIDI permission needed: ask')
  })
})
