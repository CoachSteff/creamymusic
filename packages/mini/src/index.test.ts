import { describe, expect, it } from 'vitest'
import { name } from './index.ts'

describe('@cream/mini', () => {
  it('exports its package name', () => {
    expect(name).toBe('@cream/mini')
  })
})
