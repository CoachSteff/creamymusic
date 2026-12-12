import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@creamymusic/platform', () => {
  it('exports its package name', () => {
    expect(name).toBe('@creamymusic/platform')
  })
})
