import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { expect, test } from '@playwright/test'
import { contentSecurityPolicy, inlineScriptHashes } from '../../desktop/src/csp.ts'
import { CSP_DIST } from './build-for-csp.ts'
import { openStudio } from './studio-page.ts'

// B-248 (B-246, B-247): the studio's type is the design system's, Inter for text and Fraunces for titles, from the
// self-hosted @fontsource-variable builds. The built studio (dist-e2e/, e2e/build-for-csp.ts) is served under the
// production policy of the desktop shell (packages/desktop/src/csp.ts: default-src 'self', font-src 'self' data:),
// and every request must stay on that origin.

const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json',
}

let server: Server
let origin: string

test.beforeAll(async () => {
  const csp = contentSecurityPolicy(inlineScriptHashes(await readFile(join(CSP_DIST, 'index.html'), 'utf8')))
  server = createServer(async (req, res) => {
    const path = new URL(req.url ?? '/', 'http://x').pathname
    const file = normalize(join(CSP_DIST, path === '/' ? 'index.html' : decodeURIComponent(path)))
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

test('Inter and Fraunces load from the bundle under the production CSP, with no request off the origin', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { cspViolations: string[] }
    w.cspViolations = []
    document.addEventListener('securitypolicyviolation', (e) => w.cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  const requests: string[] = []
  page.on('request', (r) => requests.push(r.url()))

  await openStudio(page, `${origin}/`)
  await page.evaluate(() => document.fonts.ready)

  const fonts = await page.evaluate(async () => {
    await Promise.all([document.fonts.load('16px "Inter Variable"'), document.fonts.load('600 16px "Fraunces Variable"')])
    const loaded = (family: string) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === family && f.status === 'loaded')
    return {
      check: document.fonts.check('16px "Inter Variable"') && document.fonts.check('600 16px "Fraunces Variable"'),
      inter: loaded('Inter Variable'),
      fraunces: loaded('Fraunces Variable'),
      body: getComputedStyle(document.querySelector('.cm-studio')!).fontFamily,
      title: getComputedStyle(document.querySelector('.cm-display, h1, h2')!).fontFamily,
      violations: (window as unknown as { cspViolations: string[] }).cspViolations,
    }
  })
  expect(fonts.check).toBe(true)
  expect(fonts.inter).toBe(true)
  expect(fonts.fraunces).toBe(true)
  expect(fonts.body).toMatch(/^"?Inter Variable"?,/)
  expect(fonts.title).toMatch(/^"?Fraunces Variable"?,/)
  expect(fonts.violations).toEqual([])
  expect(requests.filter((u) => !u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:'))).toEqual([])
  expect(requests.some((u) => u.endsWith('.woff2'))).toBe(true)
})
