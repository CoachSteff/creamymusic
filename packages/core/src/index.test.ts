import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@cream/core', () => {
  it('exports its package name', () => {
    expect(name).toBe('@cream/core')
  })
})
