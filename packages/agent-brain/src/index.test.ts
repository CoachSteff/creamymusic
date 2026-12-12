import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@cream/agent-brain', () => {
  it('exports its package name', () => {
    expect(name).toBe('@cream/agent-brain')
  })
})
