// The keyboard's instrument list in plain words (B-218). A sound of the bank keeps its code name after the words,
// so the list matches what the code and the step grid say; a sound without words here shows its own name.

import type { SYNTHS } from '../transport/voices.ts'

const synths: Record<(typeof SYNTHS)[number], string> = {
  triangle: 'Triangle synth',
  sine: 'Sine synth',
  sawtooth: 'Sawtooth synth',
  square: 'Square synth',
  fm: 'FM synth',
}

export const synthLabel = (s: (typeof SYNTHS)[number]) => synths[s]

const sounds = new Map([
  ['bd', 'Bass drum'],
  ['sd', 'Snare drum'],
  ['hh', 'Hi-hat, closed'],
  ['oh', 'Hi-hat, open'],
  ['cp', 'Clap'],
  ['flbass', 'Bass guitar'],
  ['an_bd', 'Analogue bass drum'],
  ['an_sd', 'Analogue snare drum'],
  ['an_hh', 'Analogue hi-hat, closed'],
  ['an_oh', 'Analogue hi-hat, open'],
  ['an_cp', 'Analogue clap'],
])

export function soundLabel(name: string): string {
  const words = sounds.get(name)
  return words ? `${words} (${name})` : name
}
