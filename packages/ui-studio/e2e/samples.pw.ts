import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio, peak, waitForFirstEvent } from './studio-page.ts'
import { decodeBank, sampleHash } from '../../audio-engine/src/bank.ts'
import { DECODE_RATE, type Manifest } from '../src/transport/samples.ts'

// B-013: bd, sd and hh play samples from the studio's own origin, and the studio keeps playing them offline
// after the first load. Evidence comes from the worklet itself, through __creamDebug.worklet().

// The config blocks the service worker for every other spec (B-142); offline play needs the service worker.
test.use({ serviceWorkers: 'allow' })

const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '../public/samples/manifest.json'), 'utf8')) as Manifest
const keys = manifest.sounds.flatMap((s) => s.files.map((_, i) => `${s.name}:${i}`)).sort()

async function play(page: Page, code: string) {
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
  await page.keyboard.press('Control+Enter')
}

const worklet = (page: Page) => page.evaluate(() => window.__creamDebug!.worklet())

/** Plays bd/sd/hh and checks the worklet holds every decoded sample and has received sample events. */
async function playsSamples(page: Page) {
  await play(page, '"bd hh sd hh"')
  await expect.poll(async () => Object.keys((await worklet(page)).frames).sort()).toEqual(keys)
  const { frames } = await worklet(page)
  for (const k of keys) expect(frames[k], k).toBeGreaterThan(1000)
  await expect.poll(async () => {
    const { played } = await worklet(page)
    return ['bd:0', 'sd:0', 'hh:0'].every((k) => (played[k] ?? 0) > 0)
  }).toBe(true)
  await waitForFirstEvent(page)
  await expect.poll(() => peak(page)).toBeGreaterThan(0.01)
  expect(await page.evaluate(() => window.__creamDebug!.sampleFailures)).toEqual([])
  await page.keyboard.press('Control+.')
}

test('bd, sd and hh play samples the worklet received, loaded by relative same-origin URLs', async ({ page, baseURL }) => {
  const sampleRequests: string[] = []
  page.on('request', (r) => { if (r.url().includes('/samples/')) sampleRequests.push(r.url()) })
  await openStudio(page)
  await playsSamples(page)
  // The synth stand-ins of B-008 are gone: no event reaches the worklet as a bare drum name.
  const { played } = await worklet(page)
  expect(Object.keys(played).every((k) => /^[a-z]+:\d+$/.test(k))).toBe(true)
  const origin = new URL(baseURL!).origin
  expect(sampleRequests.length).toBeGreaterThan(0)
  for (const url of sampleRequests) expect(new URL(url).origin).toBe(origin)
})

test('plays again offline after one online load, with every sample decoded and none failing', async ({ page, context }) => {
  // Playwright's Firefox applies setOffline to the page but not to its service worker's own fetches (probed
  // on 12 Dec 2026 with Playwright 1.66.0), so offline cannot be proved there; Chromium and WebKit prove it.
  test.skip(test.info().project.name === 'firefox', "Firefox's service worker ignores setOffline in Playwright")
  await openStudio(page)
  await expect.poll(() => page.evaluate(() => window.__creamOffline?.state), { timeout: 15_000 }).toBe('ready')
  await playsSamples(page)

  const failed: string[] = []
  const samples: string[] = []
  page.on('requestfailed', (r) => failed.push(r.url()))
  page.on('response', (r) => { if (r.url().includes('/samples/')) samples.push(`${r.status()} ${r.url()}`) })
  await context.setOffline(true)
  // Offline really is offline for the page: a URL the studio never loaded cannot be fetched.
  expect(await page.evaluate(() => fetch('/not-cached.txt').then(() => 'fetched', () => 'failed'))).toBe('failed')
  failed.length = 0

  await reloadStudio(page)
  await expect(page.locator('.cm-content')).toBeVisible()
  await playsSamples(page)
  expect(samples.length).toBe(keys.length + 1) // every file and the manifest
  for (const s of samples) expect(s).toMatch(/^200 /)
  expect(failed.filter((u) => u.includes('/samples/'))).toEqual([])
  await context.setOffline(false)
})

test('the browser decodes the bank to the same bits as Node: bd and every other sample hash alike (B-117)', async ({ page }) => {
  const root = join(import.meta.dirname, '../public/samples')
  const bytes = manifest.sounds.map((s) => s.files.map((f) => readFileSync(join(root, f.file))))
  const node = decodeBank(manifest, bytes, DECODE_RATE)
  expect(node.failed).toEqual([])
  const expected = Object.fromEntries(Object.entries(node.samples).map(([k, s]) => [k, sampleHash(s)]))
  await openStudio(page)
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  const hashes = await page.evaluate(() => window.__creamDebug!.sampleHashes)
  expect(hashes['bd:0']).toBe(expected['bd:0'])
  expect(hashes).toEqual(expected)
})
