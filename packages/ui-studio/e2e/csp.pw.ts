import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, normalize } from 'node:path'
import { expect, test } from '@playwright/test'
import { CSP_DIST } from './build-for-csp.ts'
import { openStudio, reloadStudio, peak, waitForFirstEvent } from './studio-page.ts'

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
  await waitForFirstEvent(page)
  await expect.poll(() => peak(page)).toBeGreaterThan(0.01)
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

// B-108: the agent chunk (agent-brain, loaded by import() only when a run starts) runs under the same policy.
// The model's replies are the recorded fixture, handed out by the stubbed llm.call in __creamDebug.runAgent.
test('a recorded agent run loads the lazy agent chunk and edits the code under the CSP', async ({ page }) => {
  const html = readFileSync(join(CSP_DIST, 'index.html'), 'utf8')
  const agentChunks = readdirSync(join(CSP_DIST, 'assets'))
    .filter((f) => f.endsWith('.js') && readFileSync(join(CSP_DIST, 'assets', f), 'utf8').includes('apply_operation'))
  expect(agentChunks.length).toBeGreaterThan(0)
  for (const f of agentChunks) expect(html, `${f} is not lazy`).not.toContain(f)
  const fixture = JSON.parse(readFileSync(join(import.meta.dirname, '../src/agent/fixtures/openai-claps.json'), 'utf8'))

  await page.addInitScript(() => {
    const w = window as unknown as { cspViolations: string[] }
    w.cspViolations = []
    document.addEventListener('securitypolicyviolation', (e) => w.cspViolations.push(`${e.violatedDirective} ${e.blockedURI}`))
  })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  const fetched: string[] = []
  page.on('response', (r) => {
    const name = new URL(r.url()).pathname.split('/').pop()!
    if (agentChunks.includes(name) && r.ok()) fetched.push(name)
  })
  const violations = () => page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations)

  await openStudio(page, `${origin}/`)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: '"bd hh sd hh"' }] }))
  })
  const response = await reloadStudio(page)
  expect(response!.headers()['content-security-policy']).toMatch(/^script-src 'self'/)
  await expect(page.locator('.cm-content')).toHaveText('"bd hh sd hh"')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples), { timeout: 15_000 }).toBe('ready')
  expect(fetched).toEqual([])

  const run = await page.evaluate(({ provider, model, prompt, replies }) => window.__creamDebug!.runAgent!({ provider, model, prompt, replies }), fixture)
  expect(run).toMatchObject({ status: 'done', steps: 4, requests: 4 })
  await expect(page.locator('.cm-content')).toHaveText('"bd cp sd cp"')
  expect(fetched.length).toBeGreaterThan(0)
  expect(await violations()).toEqual([])
  expect(errors).toEqual([])
})
