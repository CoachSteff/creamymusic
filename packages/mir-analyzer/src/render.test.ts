// Rendered audio, relative checks only: B-081 changes master levels, so no absolute level is asserted here.
import { describe, expect, it } from 'vitest'
import { render } from '@creamymusic/audio-engine'
import { parseDocument } from '@creamymusic/mini'
import { analyseBuffer, analyseTree } from './index.ts'

describe('tree and audio agree', () => {
  it('a higher melody renders with a higher centroid', async () => {
    const low = parseDocument('c2 e2 g2 c3')
    const high = parseDocument('c6 e6 g6 c7')
    const [l, h] = await Promise.all([low, high].map((d) => render(d, { cycles: 1, cps: 1 })))
    const al = analyseBuffer(l.channels, l.sampleRate)
    const ah = analyseBuffer(h.channels, h.sampleRate)
    expect(analyseTree(high, { cycles: 1 }).register!.mean).toBeGreaterThan(analyseTree(low, { cycles: 1 }).register!.mean)
    expect(ah.spectralCentroid).toBeGreaterThan(al.spectralCentroid)
    expect(al.peak).toBeGreaterThan(0)
  })
})
