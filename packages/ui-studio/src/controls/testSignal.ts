import type { MeterSource } from './ballistics.ts'

// A synthetic level for the specimen: a kick-like envelope on a slow swell, peaking just over 0 dBFS
// once every eight seconds, at the top of the swell, so the peak hold and the CLIP lamp both show. No audio involved.
export function testSignal(offsetMs = 0): MeterSource {
  return {
    read(now) {
      const t = now + offsetMs
      const beat = (t % 500) / 500
      const swell = Math.sin((t / 4000) * Math.PI) * 0.5 + 0.5
      const accent = Math.abs((t % 8000) - 2000) < 250 ? 11 : 0
      return -26 + swell * 16 - beat * 18 + accent
    },
  }
}
