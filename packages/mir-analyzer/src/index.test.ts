import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@creamymusic/mir-analyzer', () => {
  it('exports its package name', () => {
    expect(name).toBe('@creamymusic/mir-analyzer')
  })
})
