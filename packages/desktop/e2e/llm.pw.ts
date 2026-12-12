import { createServer, type IncomingHttpHeaders } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, test } from '@playwright/test'
import { launch } from './app.ts'

// Criterion 4: model calls leave through llm:request in the main process, never from the page.
// The provider URLs point at a local stub server, so no real provider is ever called.

type Seen = { url: string; headers: IncomingHttpHeaders; body: unknown }

async function stubServer() {
  const seen: Seen[] = []
  const server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => (raw += c))
    req.on('end', () => {
      seen.push({ url: req.url ?? '', headers: req.headers, body: JSON.parse(raw || 'null') })
      res.setHeader('content-type', 'application/json')
      if (req.url === '/v1/messages') res.end(JSON.stringify({ content: [{ type: 'text', text: 'stub says hi' }] }))
      else res.end(JSON.stringify({ choices: [{ message: { content: 'local stub says hi' } }] }))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return { seen, base, close: () => new Promise<void>((r) => server.close(() => r())) }
}

type Bridge = { creamymusicDesktop: { llm: Record<string, (...a: unknown[]) => Promise<unknown>> } }

test('the renderer request reaches the stub through the main process', async () => {
  const stub = await stubServer()
  const { page, close } = await launch({
    CREAMYMUSIC_LLM_URL_ANTHROPIC: `${stub.base}/v1/messages`,
    CREAMYMUSIC_LLM_URL_LOCAL: `${stub.base}/v1/chat/completions`,
  })
  try {
    const answer = await page.evaluate(async () => {
      const llm = (window as unknown as Bridge).creamymusicDesktop.llm
      await llm.setKey!('anthropic', 'test-key-not-real')
      return llm.complete!({
        provider: 'anthropic',
        model: 'stub-model',
        messages: [{ role: 'system', content: 'be brief' }, { role: 'user', content: 'play a beat' }],
        maxTokens: 64,
      })
    })
    expect(answer).toBe('stub says hi')
    expect(stub.seen).toHaveLength(1)
    const [hit] = stub.seen
    expect(hit!.url).toBe('/v1/messages')
    expect(hit!.headers['x-api-key']).toBe('test-key-not-real')
    expect(hit!.body).toEqual({ model: 'stub-model', max_tokens: 64, system: 'be brief', messages: [{ role: 'user', content: 'play a beat' }] })
    // The request came from the main process, not from Chromium's renderer.
    expect(hit!.headers.origin).toBeUndefined()

    const local = await page.evaluate(() =>
      (window as unknown as Bridge).creamymusicDesktop.llm.complete!({ provider: 'local', model: 'm', messages: [{ role: 'user', content: 'x' }] }),
    )
    expect(local).toBe('local stub says hi')
    const bad = await page.evaluate(() =>
      (window as unknown as Bridge).creamymusicDesktop.llm.complete!({ provider: 'evil', model: 'm', messages: [] }).catch((e: Error) => e.message),
    )
    expect(bad).toContain('Unknown LLM provider')
  } finally {
    await close()
    await stub.close()
  }
})

test("the page's CSP blocks a direct call to a provider origin", async () => {
  const { app, page, close } = await launch()
  try {
    // Safety net: if the CSP ever let a request through, cancel it in the network layer and record it, so
    // the test fails without reaching the real provider.
    await app.evaluate(({ session }) => {
      const g = globalThis as unknown as { leaked: string[] }
      g.leaked = []
      session.defaultSession.webRequest.onBeforeRequest({ urls: ['https://api.anthropic.com/*', 'https://api.openai.com/*'] }, (d, cb) => {
        g.leaked.push(d.url)
        cb({ cancel: true })
      })
    })
    const csp = await page.evaluate(async () => {
      const violations: string[] = []
      document.addEventListener('securitypolicyviolation', (e) => violations.push(`${e.effectiveDirective} ${e.blockedURI}`))
      const result = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', body: '{}' }).then(
        () => 'reached',
        (e: Error) => e.name,
      )
      await new Promise((r) => setTimeout(r, 100))
      return { result, violations }
    })
    expect(csp.result).toBe('TypeError')
    expect(csp.violations).toEqual(['connect-src https://api.anthropic.com/v1/messages'])
    expect(await app.evaluate(() => (globalThis as unknown as { leaked: string[] }).leaked)).toEqual([])
  } finally {
    await close()
  }
})
