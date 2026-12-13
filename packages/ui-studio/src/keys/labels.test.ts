import { describe, expect, it } from 'vitest'
import { SYNTHS } from '../transport/voices.ts'
import { soundLabel, synthLabel } from './labels.ts'

describe('the instrument list in plain words (B-218)', () => {
  it('names every synth as a synth, without "(the note voice)"', () => {
    expect(SYNTHS.map(synthLabel)).toEqual(['Triangle synth', 'Sine synth', 'Sawtooth synth', 'Square synth', 'FM synth'])
  })

  it('names the bank sounds in words, with the code name after them and no root note', () => {
    expect(soundLabel('bd')).toBe('Bass drum (bd)')
    expect(soundLabel('flbass')).toBe('Bass guitar (flbass)')
    expect(soundLabel('an_hh')).toBe('Analogue hi-hat, closed (an_hh)')
  })

  it('shows a sound it has no words for by its own name', () => {
    expect(soundLabel('mysample')).toBe('mysample')
    expect(soundLabel('constructor')).toBe('constructor')
    expect(soundLabel('__proto__')).toBe('__proto__')
  })
})
