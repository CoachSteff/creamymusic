// The event parameters the engine understands. Every field is optional; defaults are in DEFAULTS.

export type Oscillator = 'sine' | 'sawtooth' | 'square' | 'triangle' | 'noise' | 'fm';

export type SoundParams = {
  /** A built-in source (see Oscillator) or the name of a sample in the bank. */
  s?: string;
  /** Pitch as a MIDI note number (fractions allowed). Ignored when `freq` is set, for samples too. */
  note?: number;
  /** Pitch in Hz. */
  freq?: number;
  /** Linear amplitude. */
  gain?: number;
  /** Stereo position, 0 = left, 0.5 = centre, 1 = right (equal-power law). */
  pan?: number;
  /** ADSR: attack, decay and release in seconds, sustain as a level 0..1. The gate is the event's duration. */
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
  /** Low-pass cutoff in Hz and its Q (resonance). No filter when `lpf` is unset. */
  lpf?: number;
  lpq?: number;
  /** High-pass cutoff in Hz and its Q (resonance). No filter when `hpf` is unset. */
  hpf?: number;
  hpq?: number;
  /** FM: modulator frequency as a ratio of the carrier (harmonicity) and modulation index in radians. */
  fmh?: number;
  fmi?: number;
  /** Sampler: playback rate (1 = original, 2 = an octave up, negative not supported). */
  speed?: number;
  /** Delay send 0..1, delay time in seconds, feedback 0..1 (the shared delay bus takes the latest event's time and feedback). */
  delay?: number;
  delaytime?: number;
  delayfeedback?: number;
  /** Reverb send 0..1 and room size 0..1 (the shared reverb bus takes the latest event's size). */
  room?: number;
  roomsize?: number;
  /** A linear factor on top of `gain`: a mixer strip's level (B-033). 1 when unset. */
  postgain?: number;
  /** The mixer track the sound belongs to (B-033); the engine keeps a peak level per track (Engine.trackPeaks). */
  track?: number;
  /** Seed for the noise source. Defaults to one derived from the engine seed and the voice's index. */
  seed?: number;
};

/** One sound: starts at `time` seconds and holds its gate for `duration` seconds, then releases. */
export type SoundEvent = { time: number; duration: number; params: SoundParams };

export const DEFAULTS = {
  s: 'sine',
  gain: 0.8,
  pan: 0.5,
  attack: 0.001,
  decay: 0,
  sustain: 1,
  release: 0.01,
  lpq: Math.SQRT1_2,
  hpq: Math.SQRT1_2,
  fmh: 1,
  fmi: 2,
  speed: 1,
  delaytime: 0.25,
  delayfeedback: 0.5,
  roomsize: 0.5,
} as const;

export const OSCILLATORS: readonly Oscillator[] = ['sine', 'sawtooth', 'square', 'triangle', 'noise', 'fm'];

/** MIDI note to Hz, 12-tone equal temperament, A4 (69) = 440 Hz. */
export const midiToHz = (note: number) => 440 * 2 ** ((note - 69) / 12);
