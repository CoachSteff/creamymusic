import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@cream/mir-analyzer', () => {
  it('exports its package name', () => {
    expect(name).toBe('@cream/mir-analyzer')
  })
})
