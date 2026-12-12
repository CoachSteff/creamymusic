// Maps an event's sound name onto what the worklet can play. Names in the loaded sample bank (B-013) play
// a sample: "bd" is bd:0, "bd:3" the fourth file, wrapping around. Note names and numbers play a soft
// triangle; oscillator names (sine, sawtooth, ...) play as themselves; other names are silent.

import type { SoundEvent, SoundParams } from '@creamymusic/audio-engine'

/** What the transport knows about the loaded bank: how many files each name has, and its default gain. */
export type BankIndex = { counts: Record<string, number>; gains: Record<string, number> }

const NOTE: SoundParams = { s: 'triangle', gain: 0.4, attack: 0.005, decay: 0.2, sustain: 0.5, release: 0.1 }

/** The engine's key for file `index` of `name`. */
export const sampleKey = (name: string, index: number) => `${name}:${index}`

export function voice(event: SoundEvent, bank: BankIndex): SoundEvent {
  const s = event.params.s
  if (s === undefined) return { ...event, params: { ...NOTE, ...event.params, s: NOTE.s } }
  const colon = s.indexOf(':')
  const name = colon < 0 ? s : s.slice(0, colon)
  const count = bank.counts[name]
  if (!count) return event
  const n = colon < 0 ? 0 : Math.floor(Number(s.slice(colon + 1))) || 0
  const params: SoundParams = { ...event.params, s: sampleKey(name, ((n % count) + count) % count) }
  if (params.gain === undefined && bank.gains[name] !== undefined) params.gain = bank.gains[name]
  return { ...event, params }
}
