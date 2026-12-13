// B-240: measures a token migration, following the design system's README ("An existing app that carries a copy
// of the tokens"). Builds the studio (silent, VITE_CREAM_SILENT=1), serves the build, and with headless, muted
// Chromium dumps every computed --* custom property and screenshots every studio screen in light, dark and stage
// at 1800x1040, deviceScaleFactor 2, on a cold load of the starter song with motion stopped.
//
//   node scripts/capture-tokens.ts capture <outDir> [--port 4152]
//   node scripts/capture-tokens.ts compare <beforeDir> <afterDir> <reportDir> [--noise <otherBeforeDir>]
//
// capture writes tokens-<theme>.json and <theme>-<screen>.png. compare diffs the dumps by resolved value and the
// PNGs pixel by pixel, writes diff PNGs and report.md, and with --noise discounts pixels that already differ
// between two "before" runs. Nothing sounds: the build is silent and Chromium runs with --mute-audio.
import { spawn } from 'node:child_process'
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, type Page } from '@playwright/test'

const pkg = fileURLToPath(new URL('..', import.meta.url))
const THEMES = ['light', 'dark', 'stage'] as const
const VIEWS = ['Code', 'Arrange', 'Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard'] as const
const SCREEN = { viewport: { width: 1800, height: 1040 }, deviceScaleFactor: 2 }
const FREEZE = `*, *::before, *::after { animation-play-state: paused !important; animation-delay: 0s !important;
  transition: none !important; caret-color: transparent !important; }
  .cm-cursorLayer { visibility: hidden !important; }`

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(name)
  return i > 0 ? process.argv[i + 1]! : fallback
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

function run(cmd: string, args: string[], env: Record<string, string> = {}) {
  return new Promise<void>((ok, fail) => {
    const p = spawn(cmd, args, { cwd: pkg, stdio: 'inherit', env: { ...process.env, ...env } })
    p.on('exit', (code) => (code === 0 ? ok() : fail(new Error(`${cmd} ${args.join(' ')} exited ${code}`))))
  })
}

async function waitFor(url: string) {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url)).ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`${url} did not come up`)
}

/** Every custom property on :root, on .cm-studio and on the first .dense panel, raw and resolved. */
function dump(page: Page) {
  return page.evaluate(() => {
    const out: Record<string, Record<string, { raw: string; resolved: string }>> = {}
    const scopes: [string, Element | null][] = [
      [':root', document.documentElement],
      ['.cm-studio', document.querySelector('.cm-studio')],
      ['.dense', document.querySelector('.dense')],
    ]
    for (const [name, el] of scopes) {
      if (!el) continue
      const cs = getComputedStyle(el)
      const props: string[] = []
      for (let i = 0; i < cs.length; i++) if (cs[i]!.startsWith('--')) props.push(cs[i]!)
      const probe = document.createElement('div')
      probe.style.position = 'absolute'
      el.appendChild(probe)
      const scope: Record<string, { raw: string; resolved: string }> = {}
      for (const p of props.sort()) {
        const raw = cs.getPropertyValue(p).trim()
        let resolved = raw
        // Colours (light-dark() included) resolve against the element's color-scheme; lengths to px.
        if (CSS.supports('color', raw) && !/^-?[\d.]+$/.test(raw)) {
          probe.style.color = `var(${p})`
          resolved = getComputedStyle(probe).color
        } else if (CSS.supports('width', raw) && /(px|rem|em)\b/.test(raw)) {
          probe.style.width = `var(${p})`
          resolved = getComputedStyle(probe).width
        }
        scope[p] = { raw, resolved }
      }
      probe.remove()
      out[name] = scope
    }
    return out
  })
}

async function settle(page: Page) {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await page.waitForTimeout(300)
}

async function capture(outDir: string) {
  const port = Number(arg('--port', process.env.STUDIO_PORT ?? '4152'))
  mkdirSync(outDir, { recursive: true })
  // Another server on the port would be measured instead of this build.
  if (await fetch(`http://localhost:${port}`).then(() => true, () => false)) throw new Error(`port ${port} is in use`)
  const dist = mkdtempSync(join(tmpdir(), 'capture-tokens-'))
  await run('npx', ['vite', 'build', '--outDir', dist, '--emptyOutDir', '--logLevel', 'warn'], { VITE_CREAM_SILENT: '1' })
  const server = spawn('npx', ['vite', 'preview', '--outDir', dist, '--port', String(port), '--strictPort'], {
    cwd: pkg, stdio: 'ignore', detached: true,
  })
  const base = `http://localhost:${port}`
  const browser = await chromium.launch({ args: ['--mute-audio'] })
  try {
    await waitFor(base)
    for (const theme of THEMES) {
      const context = await browser.newContext({ ...SCREEN, serviceWorkers: 'block', reducedMotion: 'reduce' })
      // A cold load (no library, so the starter song opens) with the theme chosen before first paint.
      await context.addInitScript((t) => {
        if (!localStorage.getItem('creamymusic.theme.v1')) localStorage.setItem('creamymusic.theme.v1', t)
      }, theme)
      const page = await context.newPage()
      await page.goto(base)
      await page.waitForFunction(() => window.__creamDebug?.mounted === true)
      await page.addStyleTag({ content: FREEZE })
      await page.getByTestId('transport-status').getByText('Samples loaded').waitFor()
      await settle(page)
      const tokens = await dump(page)
      const views = page.getByRole('radiogroup', { name: 'Canvas view' })
      for (const view of VIEWS) {
        await views.getByRole('radio', { name: view, exact: true }).click()
        await page.mouse.move(0, 0)
        await settle(page)
        await page.screenshot({ path: join(outDir, `${theme}-${slug(view)}.png`) })
      }
      await views.getByRole('radio', { name: 'Code', exact: true }).click()
      await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Mixer' }).click()
      await page.mouse.move(0, 0)
      await settle(page)
      await page.screenshot({ path: join(outDir, `${theme}-mixer.png`) })
      // The dense scope exists once a tool panel is docked.
      const dense = (await dump(page))['.dense']
      if (dense) tokens['.dense'] = dense
      writeFileSync(join(outDir, `tokens-${theme}.json`), JSON.stringify(tokens, null, 2))
      await page.getByRole('button', { name: 'Show library' }).click()
      await page.mouse.move(0, 0)
      await settle(page)
      await page.screenshot({ path: join(outDir, `${theme}-library.png`) })
      await context.close()
    }
    // The Astryx specimen shows all three themes side by side.
    const context = await browser.newContext({ ...SCREEN, serviceWorkers: 'block', reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.goto(`${base}/specimen.html`)
    await page.addStyleTag({ content: FREEZE })
    await settle(page)
    await page.screenshot({ path: join(outDir, `specimen.png`), fullPage: true })
    await context.close()
  } finally {
    await browser.close()
    try { process.kill(-server.pid!) } catch {}
    rmSync(dist, { recursive: true, force: true })
  }
}

type Dump = Record<string, Record<string, { raw: string; resolved: string }>>

async function compare(beforeDir: string, afterDir: string, reportDir: string) {
  const noiseDir = process.argv.includes('--noise') ? arg('--noise', '') : ''
  mkdirSync(reportDir, { recursive: true })
  const lines: string[] = [`# Token and screenshot comparison`, ``, `before: ${beforeDir}`, `after: ${afterDir}`]
  if (noiseDir) lines.push(`noise floor: ${noiseDir} (a second "before" run)`)
  lines.push('', '## Computed custom properties', '', '| Theme | Scope | Property | Before | After | Kind |', '|---|---|---|---|---|---|')
  let changed = 0, added = 0, removed = 0, rawOnly = 0
  for (const theme of THEMES) {
    const a = JSON.parse(readFileSync(join(beforeDir, `tokens-${theme}.json`), 'utf8')) as Dump
    const b = JSON.parse(readFileSync(join(afterDir, `tokens-${theme}.json`), 'utf8')) as Dump
    for (const scope of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const A = a[scope] ?? {}, B = b[scope] ?? {}
      for (const p of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) {
        const x = A[p], y = B[p]
        // A property set on :root is inherited by .cm-studio and .dense: report it once, on :root.
        if (scope !== ':root' && (a[':root']?.[p] || b[':root']?.[p]) && x?.raw === a[':root']?.[p]?.raw && y?.raw === b[':root']?.[p]?.raw) continue
        if (x && y && x.raw === y.raw) continue
        const kind = !x ? 'added' : !y ? 'removed' : x.resolved === y.resolved ? 'same value, new spelling' : 'CHANGED'
        if (kind === 'added') added++
        else if (kind === 'removed') removed++
        else if (kind === 'CHANGED') changed++
        else rawOnly++
        const cell = (v?: { raw: string; resolved: string }) => (v ? `\`${v.raw}\`${v.resolved !== v.raw ? ` = ${v.resolved}` : ''}` : '')
        lines.push(`| ${theme} | ${scope} | \`${p}\` | ${cell(x)} | ${cell(y)} | ${kind} |`)
      }
    }
  }
  lines.push('', `Changed values: ${changed}. Same value, new spelling: ${rawOnly}. Added: ${added}. Removed: ${removed}.`)

  const pngs = readdirSync(beforeDir).filter((f) => f.endsWith('.png')).sort()
  const browser = await chromium.launch({ args: ['--mute-audio'] })
  const page = await browser.newPage()
  lines.push('', '## Screenshots, pixel by pixel', '', '| Screen | Pixels | Differing | Beyond the noise floor | Box |', '|---|---|---|---|---|')
  const url = (f: string) => (existsSync(f) ? 'data:image/png;base64,' + readFileSync(f).toString('base64') : '')
  for (const f of pngs) {
    const r = await page.evaluate(async ([a, b, n]) => {
      const load = async (src: string) => {
        if (!src) return null
        const img = new Image()
        img.src = src
        await img.decode()
        const c = new OffscreenCanvas(img.width, img.height)
        const g = c.getContext('2d')!
        g.drawImage(img, 0, 0)
        return g.getImageData(0, 0, img.width, img.height)
      }
      const A = (await load(a!))!, B = await load(b!), N = await load(n!)
      if (!B || B.width !== A.width || B.height !== A.height) return { total: A.width * A.height, diff: -1, beyond: -1, box: 'size differs', png: '' }
      const out = new OffscreenCanvas(A.width, A.height)
      const og = out.getContext('2d')!
      const od = og.createImageData(A.width, A.height)
      let diff = 0, beyond = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
      for (let i = 0; i < A.data.length; i += 4) {
        const d = A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2] || A.data[i + 3] !== B.data[i + 3]
        const grey = (A.data[i]! + A.data[i + 1]! + A.data[i + 2]!) / 12
        od.data[i] = od.data[i + 1] = od.data[i + 2] = grey + 160
        od.data[i + 3] = 255
        if (!d) continue
        diff++
        const noisy = N && (N.data[i] !== A.data[i] || N.data[i + 1] !== A.data[i + 1] || N.data[i + 2] !== A.data[i + 2])
        if (noisy) { od.data[i] = 255; od.data[i + 1] = 200; od.data[i + 2] = 0; continue }
        beyond++
        od.data[i] = 230; od.data[i + 1] = 0; od.data[i + 2] = 60
        const x = (i / 4) % A.width, y = Math.floor(i / 4 / A.width)
        x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y)
      }
      og.putImageData(od, 0, 0)
      const blob = await out.convertToBlob({ type: 'image/png' })
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let s = ''
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      const box = beyond ? `${x0},${y0} to ${x1},${y1} (device px)` : ''
      return { total: A.width * A.height, diff, beyond, box, png: diff ? btoa(s) : '' }
    }, [url(join(beforeDir, f)), url(join(afterDir, f)), noiseDir ? url(join(noiseDir, f)) : ''])
    if (r.png) writeFileSync(join(reportDir, `diff-${f}`), Buffer.from(r.png, 'base64'))
    lines.push(`| ${f} | ${r.total} | ${r.diff} | ${noiseDir ? r.beyond : 'n/a'} | ${r.box} |`)
  }
  await browser.close()
  writeFileSync(join(reportDir, 'report.md'), lines.join('\n') + '\n')
  console.log(lines.slice(-pngs.length - 2).join('\n'))
  console.log(`tokens: ${changed} changed, ${rawOnly} same value new spelling, ${added} added, ${removed} removed; report in ${join(reportDir, 'report.md')}`)
}

const [mode, a, b, c] = process.argv.slice(2)
if (mode === 'capture' && a) await capture(resolve(a))
else if (mode === 'compare' && a && b && c) await compare(resolve(a), resolve(b), resolve(c))
else {
  console.error('usage: capture <outDir> [--port n] | compare <before> <after> <report> [--noise <before2>]')
  process.exit(2)
}
