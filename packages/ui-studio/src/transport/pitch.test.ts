import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { renderOffline, type SoundEvent, type SoundParams } from '@creamymusic/audio-engine'
import { decodeBank, type Manifest } from '@creamymusic/audio-engine/bank'
import { liveVoice, voice } from './voices.ts'

// B-087: flbass is recorded at C2 and C3, so `note` must transpose from those roots, not from C4. Renders the
// real bank offline and finds the fundamental with a plain normalised autocorrelation.

const RATE = 48000
const dir = join(import.meta.dirname, '../../public/samples')
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')) as Manifest
const bank = decodeBank(manifest, manifest.sounds.map((s) => s.files.map((f) => readFileSync(join(dir, f.file)))), RATE)

const C3 = 130.81
const C4 = 261.63

function render(params: SoundParams): Float32Array {
  const event: SoundEvent = { time: 0, duration: 1, params }
  return renderOffline([event], { sampleRate: RATE, duration: 1, samples: bank.samples })[0]
}

/** The fundamental in Hz of x[from..from+size], searched from 40 to 1000 Hz, refined by a parabola at the peak. */
function fundamental(x: Float32Array, from = Math.round(0.05 * RATE), size = Math.round(0.2 * RATE)): number {
  const w = x.subarray(from, from + size)
  const minLag = Math.floor(RATE / 1000)
  const maxLag = Math.ceil(RATE / 40)
  const r = (lag: number) => {
    let num = 0, a = 0, b = 0
    for (let i = 0; i + lag < w.length; i++) {
      num += w[i] * w[i + lag]
      a += w[i] * w[i]
      b += w[i + lag] * w[i + lag]
    }
    return a && b ? num / Math.sqrt(a * b) : 0
  }
  const rs = Array.from({ length: maxLag + 2 }, (_, lag) => (lag < minLag - 1 ? 0 : r(lag)))
  const best = Math.max(...rs.slice(minLag, maxLag + 1))
  // The first lag whose peak comes within 0.9 of the best: the period, not a multiple of it.
  let lag = 0
  for (let k = minLag; k <= maxLag; k++) {
    if (rs[k] >= 0.9 * best && rs[k] >= rs[k - 1] && rs[k] >= rs[k + 1]) { lag = k; break }
  }
  if (!lag || best <= 0) return NaN // silence or no periodic part
  const [y0, y1, y2] = [rs[lag - 1], rs[lag], rs[lag + 1]]
  const shift = (y0 - y2) / (2 * (y0 - 2 * y1 + y2))
  return RATE / (lag + (Number.isFinite(shift) ? shift : 0))
}

const within1 = (hz: number, target: number) => expect(Math.abs(hz / target - 1), `${hz.toFixed(2)} Hz, not ${target}`).toBeLessThan(0.01)

describe('flbass plays in tune (B-087)', () => {
  it('loads the roots the manifest gives: C2 and C3', () => {
    expect(bank.failed).toEqual([])
    expect(bank.index.roots).toMatchObject({ 'flbass:0': 36, 'flbass:1': 48 })
  })

  it('s("flbass") note("c3") renders at 130.81 Hz and note("c4") at 261.63 Hz', () => {
    within1(fundamental(render(voice({ time: 0, duration: 1, params: { s: 'flbass', note: 48 } }, bank.index).params)), C3)
    within1(fundamental(render(voice({ time: 0, duration: 1, params: { s: 'flbass', note: 60 } }, bank.index).params)), C4)
  })

  it('the C3 file (flbass:1) plays the same notes', () => {
    within1(fundamental(render(voice({ time: 0, duration: 1, params: { s: 'flbass:1', note: 48 } }, bank.index).params)), C3)
    within1(fundamental(render(voice({ time: 0, duration: 1, params: { s: 'flbass:1', note: 60 } }, bank.index).params)), C4)
  })

  it('s("flbass") freq(130.81) renders at 130.81 Hz, and freq wins over note (B-162)', () => {
    within1(fundamental(render(voice({ time: 0, duration: 1, params: { s: 'flbass', freq: C3 } }, bank.index).params)), C3)
    within1(fundamental(render(voice({ time: 0, duration: 1, params: { s: 'flbass:1', freq: C4 } }, bank.index).params)), C4)
    within1(fundamental(render(voice({ time: 0, duration: 1, params: { s: 'flbass', freq: C3, note: 60 } }, bank.index).params)), C3)
  })

  it('the keyboard (liveVoice) plays flbass from the same root', () => {
    within1(fundamental(render(liveVoice(48, 'flbass', 1, bank.index))), C3)
    within1(fundamental(render(liveVoice(60, 'flbass', 1, bank.index))), C4)
  })
})
