// node scripts/analogue-kit.ts: renders the analogue drum kit (an_bd, an_sd, an_hh, an_oh, an_cp) into
// public/samples/analogue/ (B-090). Every sample is made here, by this code, from nothing but arithmetic; no recording
// or third-party sample goes in, so the kit is MIT like the rest of Creamymusic. Then run samples-manifest.mjs and
// gen:sw-cache (docs/samples.md).
//
// The recipes are the textbook ones for analogue drum machines: a kick is a sine whose pitch falls fast, a snare two
// damped tones plus noise, hats six detuned square waves through a high-pass, a clap noise bursts a few ms apart and
// a tail. Only + - * / and floor are used (with Math.round in the WAV writer), never Math.sin, Math.exp or a random
// source, so the same code writes the same bytes on every machine and src/samples.test.ts can check that it does.

import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { encodeWav } from '@creamymusic/audio-engine'

export const RATE = 44100
const PI = 3.141592653589793

/** sin(2π·p) for any p, from an odd Taylor series on [-π/2, π/2]; the error is under 1e-6. */
function sin1(p: number): number {
  let x = p - Math.floor(p) // [0, 1)
  if (x > 0.5) x -= 1 // (-0.5, 0.5]
  if (x > 0.25) x = 0.5 - x
  else if (x < -0.25) x = -0.5 - x
  const a = 2 * PI * x
  const a2 = a * a
  return a * (1 - (a2 / 6) * (1 - (a2 / 20) * (1 - (a2 / 42) * (1 - (a2 / 72) * (1 - a2 / 110)))))
}

/** The per-sample factor of an exponential decay with time constant `tau` seconds (1 - 1/n, n = tau · rate). */
const decay = (tau: number) => 1 - 1 / (tau * RATE)

/** White noise in [-1, 1) from a 32-bit xorshift, the same sequence for the same seed everywhere. */
function noise(seed: number) {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s >>>= 0
    s ^= s >>> 17
    s ^= s << 5
    s >>>= 0
    return s / 2147483648 - 1
  }
}

/** A Chamberlin state-variable filter at `freq` Hz with damping `q` (2 is gentle, small is resonant). */
function svf(freq: number, q: number) {
  const f = 2 * sin1(freq / RATE / 2)
  let low = 0
  let band = 0
  return (x: number) => {
    low += f * band
    const high = x - low - q * band
    band += f * high
    return { low, band, high }
  }
}

/** A one-pole high-pass at `freq` Hz; unlike the state-variable filter it stays stable up to Nyquist. */
function highpass(freq: number) {
  const a = 1 / (1 + (2 * PI * freq) / RATE)
  let x1 = 0
  let y1 = 0
  return (x: number) => {
    y1 = a * (y1 + x - x1)
    x1 = x
    return y1
  }
}

/** Scales to a peak of 0.9 and fades the last 64 frames to zero, so no file ends on a click. */
function finish(y: Float32Array): Float32Array {
  let peak = 0
  for (const v of y) if (Math.abs(v) > peak) peak = Math.abs(v)
  const k = peak > 0 ? 0.9 / peak : 0
  const fade = Math.min(64, y.length)
  for (let i = 0; i < y.length; i++) {
    const left = y.length - 1 - i
    y[i] *= k * (left < fade ? left / fade : 1)
  }
  return y
}

const frames = (seconds: number) => new Float32Array(Math.floor(seconds * RATE))

function kick(): Float32Array {
  const y = frames(0.9)
  const pitchK = decay(0.035)
  const ampK = decay(0.22)
  let sweep = 1
  let amp = 1
  let phase = 0
  for (let i = 0; i < y.length; i++) {
    phase += (48 + 132 * sweep) / RATE
    const attack = i < 40 ? i / 40 : 1
    const x = 1.4 * amp * attack * sin1(phase)
    y[i] = x / (1 + Math.abs(x)) // soft clip, for a little warmth
    sweep *= pitchK
    amp *= ampK
  }
  return finish(y)
}

function snare(): Float32Array {
  const y = frames(0.35)
  const rnd = noise(0x5eed5)
  const hp = svf(1800, 1.2)
  const toneK = decay(0.05)
  const noiseK = decay(0.075)
  let tone = 1
  let hiss = 1
  let p1 = 0
  let p2 = 0
  for (let i = 0; i < y.length; i++) {
    p1 += 185 / RATE
    p2 += 330 / RATE
    const body = tone * (0.6 * sin1(p1) + 0.35 * sin1(p2))
    y[i] = body + 0.8 * hiss * hp(rnd()).high
    tone *= toneK
    hiss *= noiseK
  }
  return finish(y)
}

// Six square waves at inharmonic ratios give the metallic ring of an analogue hat.
const METAL = [205.3, 304.4, 369.6, 522.7, 540, 800]

function hat(seconds: number, tau: number, seed: number): Float32Array {
  const y = frames(seconds)
  const rnd = noise(seed)
  const hp1 = highpass(6000)
  const hp2 = highpass(6000)
  const k = decay(tau)
  const phases = METAL.map(() => 0)
  let amp = 1
  for (let i = 0; i < y.length; i++) {
    let metal = 0
    for (let j = 0; j < METAL.length; j++) {
      phases[j] += METAL[j] / RATE
      metal += phases[j] - Math.floor(phases[j]) < 0.5 ? 1 : -1
    }
    const attack = i < 20 ? i / 20 : 1
    y[i] = amp * attack * hp2(hp1(metal / 6 + 0.3 * rnd()))
    amp *= k
  }
  return finish(y)
}

function clap(): Float32Array {
  const y = frames(0.45)
  const rnd = noise(0xc1a9)
  const bp = svf(1200, 0.5)
  const burstK = decay(0.004)
  const tailK = decay(0.09)
  const starts = [0, 0.011, 0.022, 0.032].map((s) => Math.floor(s * RATE))
  let burst = 0
  let tail = 0
  for (let i = 0; i < y.length; i++) {
    const n = starts.indexOf(i)
    if (n >= 0 && n < 3) burst = 1
    if (n === 3) { burst = 1; tail = 0.7 }
    y[i] = bp(rnd()).band * (burst + tail)
    burst *= burstK
    tail *= tailK
  }
  return finish(y)
}

/** Every file of the kit, by its path in the bank, as the WAV bytes this script writes. */
export function renderKit(): Record<string, Uint8Array> {
  const wav = (y: Float32Array) => encodeWav([y], RATE)
  return {
    'analogue/an_bd.wav': wav(kick()),
    'analogue/an_sd.wav': wav(snare()),
    'analogue/an_hh.wav': wav(hat(0.15, 0.025, 0x4a71)),
    'analogue/an_oh.wav': wav(hat(0.8, 0.22, 0x0b3e)),
    'analogue/an_cp.wav': wav(clap()),
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(import.meta.dirname, '../public/samples')
  mkdirSync(join(root, 'analogue'), { recursive: true })
  for (const [file, bytes] of Object.entries(renderKit())) {
    writeFileSync(join(root, file), bytes)
    console.log(`${file}: ${bytes.length} bytes`)
  }
}
