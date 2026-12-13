import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { expect, test } from '@playwright/test'
import { CSP_DIST } from './build-for-csp.ts'
import { openStudio } from './studio-page.ts'

// B-063: the built studio runs under script-src 'self' with no 'unsafe-eval'. Only the inline theme script in
// index.html is allowed by its hash, as the desktop shell does. Each worker serves dist-e2e/ on a free port.

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2',
}

// A page script (allowed by its hash) that tries string evaluation. Browsers exempt code run by
// page.evaluate from the eval check, so the probe waits for a timer to run outside that call.
const PROBE = "setTimeout(() => { try { new Function('return 1')(); document.body.dataset.evalProbe = 'ran' } catch (e) { document.body.dataset.evalProbe = e.name } })"
const sha256 = (text: string) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`

let server: Server
let origin: string

test.beforeAll(async () => {
  const html = await readFile(join(CSP_DIST, 'index.html'), 'utf8')
  const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => sha256(m[1]!))
  hashes.push(sha256(PROBE))
  const csp = `script-src 'self' ${hashes.join(' ')}`.trim()
  expect(csp).not.toContain('unsafe')
  server = createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    const file = normalize(join(CSP_DIST, path === '/' ? 'index.html' : path))
    if (!file.startsWith(CSP_DIST)) return void res.writeHead(404).end()
    try {
      const body = await readFile(file)
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Security-Policy': csp })
      res.end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

test.afterAll(() => new Promise<void>((done) => server.close(() => done())))

test('the built studio plays under a CSP without unsafe-eval', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { cspViolations: string[] }
    w.cspViolations = []
    document.addEventListener('securitypolicyviolation', (e) => w.cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const violations = () => page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)

  const response = await openStudio(page, `${origin}/`)
  expect(response!.headers()['content-security-policy']).toMatch(/^script-src 'self'/)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"bd hh sd hh"')
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.scheduled)).toBeGreaterThan(0)
  // The worklet loaded under the policy too: it makes sound.
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.level())).toBeGreaterThan(0.01)
  await page.keyboard.press('Control+.')
  // The bank was decoded in its Worker, which the policy allows as 'self' too (B-132).
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples)).toBe('ready')
  expect(await page.evaluate(() => window.__creamDebug!.decodeTiming.worker)).toBe(true)
  expect(await violations()).toEqual([])
  expect(errors).toEqual([])

  // The policy is really enforced: string evaluation is refused and reported.
  await page.evaluate((probe) => {
    const script = document.createElement('script')
    script.textContent = probe
    document.body.append(script)
  }, PROBE)
  await expect(page.locator('body')).toHaveAttribute('data-eval-probe', 'EvalError')
  await expect.poll(violations).toHaveLength(1)
})
