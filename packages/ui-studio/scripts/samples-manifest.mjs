// node scripts/samples-manifest.mjs: writes public/samples/manifest.json from the table below and the files on
// disk (sha256 and size). The files themselves were downloaded once, by hand, from the pinned commits below, except
// the analogue kit, which scripts/analogue-kit.ts renders (run it first); docs/samples.md records where each came from and under which licence.

import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '../public/samples')

const VCSL = 'https://github.com/sgossner/VCSL/blob/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e'
const FLBASS = 'https://github.com/cleary/samples-flbass/blob/f0c5f4ee19c2825060a5d5bfda9508f601e81b20'
const KIT = 'packages/ui-studio/scripts/analogue-kit.ts'

export const PACKS = {
  vcsl: {
    name: 'Versilian Community Sample Library (VCSL)',
    licence: 'CC0-1.0',
    source: 'https://github.com/sgossner/VCSL',
    licenceUrl: `${VCSL}/LICENSE`,
  },
  flbass: {
    name: 'samples-flbass (Bernard Gray), a Clean-Samples pack',
    licence: 'CC0-1.0',
    source: 'https://github.com/cleary/samples-flbass',
    licenceUrl: `${FLBASS}/LICENSE`,
  },
  // B-090: no recording, no third party. Paths are relative to the repository root.
  analogue: {
    name: 'Creamymusic analogue kit, an 808-style drum kit',
    licence: 'MIT',
    source: KIT,
    licenceUrl: 'LICENSE',
    rendered: `The one-shots were rendered by Creamymusic's own code, ${KIT} (MIT), and contain no third-party samples.`,
  },
}

// gain: a default level so the quiet acoustic recordings sit near the others; an event's own gain wins.
// A file's optional third entry is its root, the MIDI note it was recorded at (from its source name: c2 is 36);
// a sound may set `root` for all its files. With neither, `note` transposes from C4 (B-087).
const SOUNDS = [
  { name: 'bd', pack: 'vcsl', gain: 2, files: [
    ['bd/BDrumNew_hit_v5_rr1_Sum.wav', `${VCSL}/Membranophones/Struck%20Membranophones/Bass%20Drum%201/BDrumNew_hit_v5_rr1_Sum.wav`],
    ['bd/BDrumNew_hit_v3_rr1_Sum.wav', `${VCSL}/Membranophones/Struck%20Membranophones/Bass%20Drum%201/BDrumNew_hit_v3_rr1_Sum.wav`],
  ] },
  { name: 'sd', pack: 'vcsl', gain: 3, files: [
    ['sd/Snare3M_HitSN_v4_rr1_Mid.wav', `${VCSL}/Membranophones/Struck%20Membranophones/Snare%20Drum,%20Modern%202/Snare3M_HitSN_v4_rr1_Mid.wav`],
    ['sd/Snare2_HitSN_v5_rr1_Mid.wav', `${VCSL}/Membranophones/Struck%20Membranophones/Snare%20Drum,%20Modern%201/Snare2_HitSN_v5_rr1_Mid.wav`],
  ] },
  { name: 'hh', pack: 'vcsl', gain: 4, files: [
    ['hh/HiHat_HitC_v2_rr1_Mid.wav', `${VCSL}/Idiophones/Struck%20Idiophones/Hi-Hat%20Cymbal/HiHat_HitC_v2_rr1_Mid.wav`],
    ['hh/HiHat_Close_rr1_Mid.wav', `${VCSL}/Idiophones/Struck%20Idiophones/Hi-Hat%20Cymbal/HiHat_Close_rr1_Mid.wav`],
  ] },
  { name: 'oh', pack: 'vcsl', gain: 2, files: [
    ['oh/HiHat_HitO_rr1_Mid.wav', `${VCSL}/Idiophones/Struck%20Idiophones/Hi-Hat%20Cymbal/HiHat_HitO_rr1_Mid.wav`],
  ] },
  { name: 'cp', pack: 'vcsl', gain: 0.7, files: [
    ['cp/Clap_rr1.wav', `${VCSL}/Idiophones/Struck%20Idiophones/Claps/Clap_rr1.wav`],
  ] },
  { name: 'flbass', pack: 'flbass', gain: 0.7, files: [
    ['flbass/01_c2_finger_short_neck.wav', `${FLBASS}/01_c2_finger_short_neck.wav`, 36],
    ['flbass/08_c3_finger_short_neck.wav', `${FLBASS}/08_c3_finger_short_neck.wav`, 48],
  ] },
  ...['bd', 'sd', 'hh', 'oh', 'cp'].map((n) => ({ name: `an_${n}`, pack: 'analogue', gain: 1, files: [
    [`analogue/an_${n}.wav`, KIT],
  ] })),
]

const manifest = {
  version: 1,
  packs: PACKS,
  sounds: SOUNDS.map((s) => ({
    name: s.name,
    licence: PACKS[s.pack].licence,
    pack: s.pack,
    gain: s.gain,
    ...(s.root === undefined ? {} : { root: s.root }),
    files: s.files.map(([file, origin, note]) => {
      const bytes = readFileSync(join(root, file))
      return { file, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, origin,
        ...(note === undefined ? {} : { root: note }) }
    }),
  })),
}

writeFileSync(join(root, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
const files = manifest.sounds.flatMap((s) => s.files)
console.log(`${files.length} files, ${files.reduce((n, f) => n + f.bytes, 0)} bytes`)
