import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeWav } from '@creamymusic/audio-engine'
import { renderKit } from '../scripts/analogue-kit.ts'
import type { Manifest } from './transport/samples.ts'

// B-013: the starter bank under public/samples matches its manifest byte for byte, and every sound carries
// a licence Creamymusic may ship (CONTRIBUTING.md; docs/samples.md lists the packs).

const root = join(import.meta.dirname, '../public/samples')
const repo = join(import.meta.dirname, '../../..')
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')) as Manifest
const SHIPPABLE = new Set(['CC0-1.0', 'MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'LicenseRef-PublicDomain'])
const files = manifest.sounds.flatMap((s) => s.files)

/** A path relative to the bank with forward slashes, as the manifest writes it, whatever the OS separator. */
const bankPath = (path: string) => path.replaceAll('\\', '/')

const onDisk = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n)
  return statSync(p).isDirectory() ? onDisk(p) : [bankPath(relative(root, p))]
})

describe('starter sample bank', () => {
  it.each(files.map((f) => [f.file, f] as const))('%s matches its sha256 and size', (_, f) => {
    const bytes = readFileSync(join(root, f.file))
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(f.sha256)
    expect(bytes.length).toBe(f.bytes)
  })

  it('gives every sound and every pack a shippable licence', () => {
    for (const s of manifest.sounds) {
      expect(SHIPPABLE.has(s.licence), `${s.name}: ${s.licence}`).toBe(true)
      expect(manifest.packs[s.pack]?.licence, s.name).toBe(s.licence)
      expect(s.files.length, s.name).toBeGreaterThan(0)
    }
    // A pack our own code rendered links the repository's own files; every other pack links its upstream.
    for (const p of Object.values(manifest.packs)) {
      if (p.rendered) for (const path of [p.source, p.licenceUrl]) expect(existsSync(join(repo, path)), path).toBe(true)
      else expect(p.licenceUrl).toMatch(/^https:\/\//)
    }
  })

  it('has bd, sd, hh, cp, oh and a tonal sound, 5 MB or less in total', () => {
    expect(manifest.sounds.map((s) => s.name)).toEqual(expect.arrayContaining(['bd', 'sd', 'hh', 'cp', 'oh', 'flbass']))
    expect(files.reduce((n, f) => n + f.bytes, 0)).toBeLessThanOrEqual(5_000_000)
  })

  it('gives flbass its recorded roots, C2 (36) and C3 (48), and no other sound a root, so they stay at C4 (B-087)', () => {
    const roots = manifest.sounds.flatMap((s) => [
      ...(s.root === undefined ? [] : [[s.name, s.root]]),
      ...s.files.filter((f) => f.root !== undefined).map((f) => [f.file, f.root]),
    ])
    expect(roots).toEqual([['flbass/01_c2_finger_short_neck.wav', 36], ['flbass/08_c3_finger_short_neck.wav', 48]])
  })

  it('compares paths with forward slashes, so Windows paths match the manifest', () => {
    expect(bankPath(win32.relative('C:\\cream\\public\\samples', 'C:\\cream\\public\\samples\\bd\\x.wav'))).toBe('bd/x.wav')
    expect(bankPath('flbass/01.wav')).toBe('flbass/01.wav')
  })

  it('ships no file the manifest does not list', () => {
    expect(onDisk(root).filter((f) => f !== 'manifest.json').sort()).toEqual(files.map((f) => f.file).sort())
  })
})

// B-090: an 808-style kit that Creamymusic's own code renders (MIT), so no third-party 808 sample ships.
describe('the analogue kit', () => {
  const kit = manifest.sounds.filter((s) => s.pack === 'analogue')

  it('has an_bd, an_sd, an_hh, an_oh and an_cp, MIT, and says our own script rendered them', () => {
    expect(kit.map((s) => s.name)).toEqual(['an_bd', 'an_sd', 'an_hh', 'an_oh', 'an_cp'])
    const pack = manifest.packs.analogue
    expect(pack).toMatchObject({ licence: 'MIT', source: 'packages/ui-studio/scripts/analogue-kit.ts', licenceUrl: 'LICENSE' })
    expect(pack.rendered).toMatch(/rendered by Creamymusic's own code, packages\/ui-studio\/scripts\/analogue-kit\.ts \(MIT\)/)
    expect(readFileSync(join(repo, 'LICENSE'), 'utf8')).toMatch(/^MIT License/)
    for (const s of kit) for (const f of s.files) expect(f.origin).toBe(pack.source)
  })

  it('is byte for byte what scripts/analogue-kit.ts renders', () => {
    const rendered = renderKit()
    expect(Object.keys(rendered).sort()).toEqual(kit.flatMap((s) => s.files.map((f) => f.file)).sort())
    for (const [file, bytes] of Object.entries(rendered)) {
      expect(Buffer.from(bytes).equals(readFileSync(join(root, file))), file).toBe(true)
    }
  })

  it('sounds like its name: a kick that falls to about 50 Hz, bright hats, an open hat that rings longer', () => {
    const load = (name: string) => decodeWav(readFileSync(join(root, `analogue/${name}.wav`))).channels[0]
    // Zero crossings per second over a stretch, halved: a rough frequency, enough to tell the voices apart.
    const hz = (y: Float32Array, from = 0, to = y.length) => {
      let c = 0
      for (let i = from + 1; i < to; i++) if ((y[i - 1] < 0) !== (y[i] < 0)) c++
      return c / 2 / ((to - from) / 44100)
    }
    const bd = load('an_bd')
    expect(hz(bd, 0, 1000)).toBeGreaterThan(90)
    expect(hz(bd, 8820, 26460)).toBeGreaterThan(40)
    expect(hz(bd, 8820, 26460)).toBeLessThan(60)
    expect(hz(load('an_hh'))).toBeGreaterThan(8000)
    expect(hz(load('an_oh'))).toBeGreaterThan(8000)
    expect(hz(load('an_cp'))).toBeLessThan(hz(load('an_hh')))
    // Open hat rings far longer than the closed one.
    expect(load('an_oh').length).toBeGreaterThan(4 * load('an_hh').length)
  })
})
