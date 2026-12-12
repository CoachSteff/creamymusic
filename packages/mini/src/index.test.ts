import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@creamymusic/mini', () => {
  it('exports its package name', () => {
    expect(name).toBe('@creamymusic/mini')
  })
})
