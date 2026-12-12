// npm run desktop:build: builds the studio, bundles the main process and the preload with esbuild, and
// packages an unsigned macOS arm64 .app with @electron/packager (signing and notarising are B-005).
//
// Output: packages/desktop/build/out/Creamymusic-darwin-arm64/Creamymusic.app

import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { packager } from '@electron/packager'

const here = resolve(import.meta.dirname, '..')
const root = resolve(here, '../..')
const stage = join(here, 'build/app')
const out = join(here, 'build/out')
const electronVersion = createRequire(import.meta.url)('electron/package.json').version

execFileSync('npm', ['run', 'build', '-w', '@creamymusic/ui-studio'], { cwd: root, stdio: 'inherit' })

rmSync(stage, { recursive: true, force: true })
mkdirSync(stage, { recursive: true })
const common = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], logLevel: 'warning' }
await build({ ...common, entryPoints: [join(here, 'src/main.ts')], outfile: join(stage, 'main.cjs') })
// A sandboxed preload may only require('electron'), so everything else is bundled into one file.
await build({ ...common, entryPoints: [join(here, 'src/preload.ts')], outfile: join(stage, 'preload.cjs') })

// The studio only, without the design specimen (a second Vite entry that the app never loads).
const dist = join(root, 'packages/ui-studio/dist')
cpSync(dist, join(stage, 'renderer'), { recursive: true, filter: (src) => !/[\\/]specimen[^\\/]*$/.test(src) })

const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'))
writeFileSync(
  join(stage, 'package.json'),
  JSON.stringify({ name: 'creamymusic', productName: 'Creamymusic', version: pkg.version, license: 'MIT', main: 'main.cjs' }, null, 2),
)

const [appDir] = await packager({
  dir: stage,
  out,
  name: 'Creamymusic',
  platform: 'darwin',
  arch: 'arm64',
  electronVersion,
  appBundleId: 'live.coachsteff.creamymusic',
  appCategoryType: 'public.app-category.music',
  asar: true,
  overwrite: true,
  prune: false,
  quiet: true,
})

const app = join(appDir, 'Creamymusic.app')
const size = execFileSync('du', ['-sk', app], { encoding: 'utf8' }).split('\t')[0]
console.log(`Built ${app}`)
console.log(`Electron ${electronVersion}, ${(Number(size) / 1024).toFixed(1)} MiB on disk (du -sk)`)
