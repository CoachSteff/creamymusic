import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@creamymusic/audio-engine', () => {
  it('exports its package name', () => {
    expect(name).toBe('@creamymusic/audio-engine')
  })
})
