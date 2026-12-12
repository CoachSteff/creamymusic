import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@creamymusic/agent-brain', () => {
  it('exports its package name', () => {
    expect(name).toBe('@creamymusic/agent-brain')
  })
})
