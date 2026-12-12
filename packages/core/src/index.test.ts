import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@creamymusic/core', () => {
  it('exports its package name', () => {
    expect(name).toBe('@creamymusic/core')
  })
})
