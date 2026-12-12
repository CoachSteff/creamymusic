// Maps an event's sound name onto what the worklet can play. Names in the loaded sample bank (B-013) play
// a sample: "bd" is bd:0, "bd:3" the fourth file, wrapping around. Note names and numbers play a soft
// triangle; oscillator names (sine, sawtooth, ...) play as themselves; other names are silent. Until the
// bank is in (or if it fails to load), bd, sd and hh play synth stand-ins, so Play sounds at once (B-089).

import type { SoundEvent, SoundParams } from '@creamymusic/audio-engine'

/** What the transport knows about the loaded bank: how many files each name has, and its default gain. */
export type BankIndex = { counts: Record<string, number>; gains: Record<string, number> }

const DRUMS: Record<string, SoundParams> = {
  bd: { s: 'sine', note: 36, gain: 1, attack: 0.001, decay: 0.3, sustain: 0, release: 0.02 },
  sd: { s: 'noise', lpf: 5000, hpf: 400, gain: 0.5, attack: 0.001, decay: 0.15, sustain: 0, release: 0.02 },
  hh: { s: 'noise', hpf: 8000, gain: 0.3, attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
}

const NOTE: SoundParams = { s: 'triangle', gain: 0.4, attack: 0.005, decay: 0.2, sustain: 0.5, release: 0.1 }

/** The engine's key for file `index` of `name`. */
export const sampleKey = (name: string, index: number) => `${name}:${index}`

export function voice(event: SoundEvent, bank: BankIndex): SoundEvent {
  const s = event.params.s
  if (s === undefined) return { ...event, params: { ...NOTE, ...event.params, s: NOTE.s } }
  const colon = s.indexOf(':')
  const name = colon < 0 ? s : s.slice(0, colon)
  const count = bank.counts[name]
  if (!count) {
    const drum = DRUMS[name]
    if (!drum) return event
    // Keep what the pattern set (gain, attack, ...) over the stand-in's defaults, but not an explicit
    // undefined, which would wipe a default such as bd's note 36; the stand-in keeps its own synth.
    const set = Object.fromEntries(Object.entries(event.params).filter(([, v]) => v !== undefined))
    return { ...event, params: { ...drum, ...set, s: drum.s } }
  }
  const n = colon < 0 ? 0 : Math.floor(Number(s.slice(colon + 1))) || 0
  const params: SoundParams = { ...event.params, s: sampleKey(name, ((n % count) + count) % count) }
  if (params.gain === undefined && bank.gains[name] !== undefined) params.gain = bank.gains[name]
  return { ...event, params }
}

/** The synth voices the keyboard offers (B-078), the pattern's note voice first. */
export const SYNTHS = ['triangle', 'sine', 'sawtooth', 'square', 'fm'] as const

/**
 * The params for one live note: MIDI `note` on `instrument`, a synth voice or a sound name from the bank, at
 * `velocity` 0..1. A sample plays transposed from C4; until the bank is in, bd, sd and hh play their stand-ins.
 */
export function liveVoice(note: number, instrument: string, velocity: number, bank: BankIndex): SoundParams {
  if ((SYNTHS as readonly string[]).includes(instrument)) return { ...NOTE, s: instrument, note, gain: (NOTE.gain ?? 1) * velocity }
  const { params } = voice({ time: 0, duration: 0, params: { s: instrument, note } }, bank)
  return { ...params, gain: (params.gain ?? 0.8) * velocity }
}
