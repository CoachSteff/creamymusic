import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@cream/platform', () => {
  it('exports its package name', () => {
    expect(name).toBe('@cream/platform')
  })
})
