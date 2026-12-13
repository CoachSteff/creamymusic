import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Manifest } from './transport/samples.ts'

// B-013: the starter bank under public/samples matches its manifest byte for byte, and every sound carries
// a licence Creamymusic may ship (CONTRIBUTING.md; docs/samples.md lists the packs).

const root = join(import.meta.dirname, '../public/samples')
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
    for (const p of Object.values(manifest.packs)) expect(p.licenceUrl).toMatch(/^https:\/\//)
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
