import { describe, expect, it } from 'vitest'
import { sliderKey } from './keys.ts'

describe('sliderKey', () => {
  it('maps the APG keys and Shift for a tenth of a step', () => {
    expect(sliderKey({ key: 'ArrowUp', shiftKey: false })).toBe(1)
    expect(sliderKey({ key: 'ArrowLeft', shiftKey: true })).toBe(-0.1)
    expect(sliderKey({ key: 'Home', shiftKey: false })).toBe('min')
    expect(sliderKey({ key: 'End', shiftKey: false })).toBe('max')
    expect(sliderKey({ key: 'a', shiftKey: false })).toBeNull()
  })
})
