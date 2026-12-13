// Maps an event's sound name onto what the worklet can play. Names in the loaded sample bank (B-013) play
// a sample: "bd" is bd:0, "bd:3" the fourth file, wrapping around. Note names and numbers play a soft
// triangle; oscillator names (sine, sawtooth, ...) play as themselves; other names are silent. Until the
// bank is in (or if it fails to load), bd, sd and hh play synth stand-ins, so Play sounds at once (B-089).

import type { SoundEvent, SoundParams } from '@creamymusic/audio-engine'
import { bankVoice, type BankIndex } from '@creamymusic/audio-engine/bank'

export { sampleKey, type BankIndex } from '@creamymusic/audio-engine/bank'

const DRUMS: Record<string, SoundParams> = {
  bd: { s: 'sine', note: 36, gain: 1, attack: 0.001, decay: 0.3, sustain: 0, release: 0.02 },
  sd: { s: 'noise', lpf: 5000, hpf: 400, gain: 0.5, attack: 0.001, decay: 0.15, sustain: 0, release: 0.02 },
  hh: { s: 'noise', hpf: 8000, gain: 0.3, attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
}

const NOTE: SoundParams = { s: 'triangle', gain: 0.4, attack: 0.005, decay: 0.2, sustain: 0.5, release: 0.1 }

// What the pattern set, without explicit undefineds, which would wipe a default (bd's note 36, NOTE's gain 0.4).
const defined = (params: SoundParams): SoundParams =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined))

export function voice(event: SoundEvent, bank: BankIndex): SoundEvent {
  const s = event.params.s
  if (s === undefined) return { ...event, params: { ...NOTE, ...defined(event.params), s: NOTE.s } }
  const colon = s.indexOf(':')
  const name = colon < 0 ? s : s.slice(0, colon)
  // Own properties only, so "constructor" or "toString" plays nothing (B-098).
  const count = Object.hasOwn(bank.counts, name) ? bank.counts[name] : 0
  if (!count) {
    const drum = Object.hasOwn(DRUMS, name) ? DRUMS[name] : undefined
    if (!drum) return event
    // Keep what the pattern set (gain, attack, ...) over the stand-in's defaults; it keeps its own synth.
    return { ...event, params: { ...drum, ...defined(event.params), s: drum.s } }
  }
  return bankVoice(event, bank)
}

/** The synth voices the keyboard offers (B-078), the pattern's note voice first. */
export const SYNTHS = ['triangle', 'sine', 'sawtooth', 'square', 'fm'] as const

/**
 * The params for one live note: MIDI `note` on `instrument`, a synth voice or a sound name from the bank, at
 * `velocity` 0..1. A sample plays transposed from its root (the manifest's, else C4; B-087); until the bank is
 * in, bd, sd and hh play their stand-ins.
 */
export function liveVoice(note: number, instrument: string, velocity: number, bank: BankIndex): SoundParams {
  if ((SYNTHS as readonly string[]).includes(instrument)) return { ...NOTE, s: instrument, note, gain: (NOTE.gain ?? 1) * velocity }
  const { params } = voice({ time: 0, duration: 0, params: { s: instrument, note } }, bank)
  return { ...params, gain: (params.gain ?? 0.8) * velocity }
}
