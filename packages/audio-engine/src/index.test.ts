import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@cream/audio-engine', () => {
  it('exports its package name', () => {
    expect(name).toBe('@cream/audio-engine')
  })
})
