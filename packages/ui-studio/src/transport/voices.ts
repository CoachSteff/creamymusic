// Synth stand-ins for the drum names until samples arrive (B-013). Note names and numbers play a soft
// triangle; oscillator names (sine, sawtooth, ...) play as themselves; other names are silent for now.

import type { SoundEvent, SoundParams } from '@creamymusic/audio-engine'

const DRUMS: Record<string, SoundParams> = {
  bd: { s: 'sine', note: 36, gain: 1, attack: 0.001, decay: 0.3, sustain: 0, release: 0.02 },
  sd: { s: 'noise', lpf: 5000, hpf: 400, gain: 0.5, attack: 0.001, decay: 0.15, sustain: 0, release: 0.02 },
  hh: { s: 'noise', hpf: 8000, gain: 0.3, attack: 0.001, decay: 0.05, sustain: 0, release: 0.01 },
}

const NOTE: SoundParams = { s: 'triangle', gain: 0.4, attack: 0.005, decay: 0.2, sustain: 0.5, release: 0.1 }

export function voice(event: SoundEvent): SoundEvent {
  const s = event.params.s
  if (s === undefined) return { ...event, params: { ...NOTE, ...event.params, s: NOTE.s } }
  const drum = DRUMS[s.split(':')[0]]
  return drum ? { ...event, params: { ...drum } } : event
}
