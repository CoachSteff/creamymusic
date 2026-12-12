import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { contentSecurityPolicy, inlineScriptHashes } from './csp.ts'
import { checkRequest, LlmProxy, providerUrl } from './llm.ts'
import { checkTarget } from './osc-bridge.ts'
import { appProtocolHandler, resolveAppPath } from './protocol.ts'

describe('csp', () => {
  it('allows connections to the app itself only', () => {
    const csp = contentSecurityPolicy()
    expect(csp).toContain("connect-src 'self';")
    expect(csp).not.toMatch(/anthropic|openai|https:|\*/)
    expect(csp).toContain("object-src 'none'")
  })

  it('never allows eval', () => {
    expect(contentSecurityPolicy()).toContain("script-src 'self';")
    expect(contentSecurityPolicy(["'sha256-x'"])).not.toContain('unsafe-eval')
  })

  it('hashes inline scripts so script-src needs no unsafe-inline', () => {
    const [hash] = inlineScriptHashes('<script>var a = 1</script><script type="module" src="/x.js"></script>')
    expect(inlineScriptHashes('<script src="/a.js"></script>')).toEqual([])
    expect(hash).toMatch(/^'sha256-[A-Za-z0-9+/]+=*'$/)
    expect(contentSecurityPolicy([hash!])).toContain(hash)
    expect(contentSecurityPolicy([hash!])).not.toContain("'unsafe-inline' 'sha")
  })
})

describe('app protocol', () => {
  const root = mkdtempSync(join(tmpdir(), 'creamymusic-protocol-'))
  writeFileSync(join(root, 'index.html'), '<script>1</script>')

  it('never serves a path outside the renderer folder', () => {
    expect(resolveAppPath(root, 'app://creamymusic/')).toBe(join(root, 'index.html'))
    expect(resolveAppPath(root, 'app://creamymusic/assets/a.js')).toBe(join(root, 'assets/a.js'))
    // The URL parser folds %2e%2e segments itself, so this one lands inside the folder.
    expect(resolveAppPath(root, 'app://creamymusic/%2e%2e/%2e%2e/etc/passwd')).toBe(join(root, 'etc/passwd'))
    expect(resolveAppPath(root, 'app://creamymusic/..%2f..%2fetc%2fpasswd')).toBeUndefined()
    expect(resolveAppPath(root, 'app://other/index.html')).toBeUndefined()
  })

  it('serves files with the CSP header and refuses other methods', async () => {
    const handle = appProtocolHandler(root)
    const res = await handle(new Request('app://creamymusic/index.html'))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-security-policy')).toContain("connect-src 'self'")
    expect(res.headers.get('content-security-policy')).toContain("'sha256-")
    expect((await handle(new Request('app://creamymusic/missing.js'))).status).toBe(404)
    expect((await handle(new Request('app://creamymusic/index.html', { method: 'POST', body: 'x' }))).status).toBe(405)
  })

  // B-013: the studio's public/ folder is what Vite copies into the renderer, so serve the bank from there.
  it('serves the sample bank: the manifest as JSON and every file byte for byte as audio/wav', async () => {
    const studio = join(import.meta.dirname, '../../ui-studio/public')
    const handle = appProtocolHandler(studio)
    const res = await handle(new Request('app://creamymusic/samples/manifest.json'))
    expect(res.headers.get('content-type')).toBe('application/json')
    const manifest = await res.json() as { sounds: { files: { file: string; sha256: string }[] }[] }
    const files = manifest.sounds.flatMap((s) => s.files)
    expect(files.length).toBeGreaterThan(0)
    for (const f of files) {
      const wav = await handle(new Request(new URL(f.file, 'app://creamymusic/samples/').href))
      expect(wav.status, f.file).toBe(200)
      expect(wav.headers.get('content-type')).toBe('audio/wav')
      expect(createHash('sha256').update(new Uint8Array(await wav.arrayBuffer())).digest('hex')).toBe(f.sha256)
    }
    expect(readFileSync(join(studio, 'samples/manifest.json'), 'utf8')).toContain('CC0-1.0')
  })
})

describe('llm proxy', () => {
  const request = { provider: 'anthropic', model: 'm', messages: [{ role: 'user', content: 'hi' }] }

  it('validates the request shape', () => {
    expect(() => checkRequest({ ...request, provider: 'evil' })).toThrow(/Unknown LLM provider/)
    expect(() => checkRequest({ ...request, messages: [{ role: 'tool', content: 'x' }] })).toThrow(/Malformed/)
    expect(() => checkRequest({ ...request, maxTokens: -1 })).toThrow(/maxTokens/)
    expect(checkRequest({ ...request, extra: 'dropped' })).toEqual({ ...request, maxTokens: undefined, endpoint: undefined })
  })

  it('needs a key for a hosted provider and sends it only from the main process', async () => {
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'yo' }] }) }))
    const proxy = new LlmProxy(fetch, {})
    await expect(proxy.complete(request)).rejects.toThrow(/No API key/)
    proxy.setKey('anthropic', 'k')
    expect(await proxy.complete(request)).toBe('yo')
    const [url, init] = fetch.mock.calls[0] as unknown as [string, { headers: Record<string, string> }]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init.headers['x-api-key']).toBe('k')
    proxy.forgetKey('anthropic')
    expect(proxy.hasKey('anthropic')).toBe(false)
  })

  it('sends a raw tool-calling body with the key added in the main process (B-026)', async () => {
    const reply = { choices: [{ message: { role: 'assistant', content: 'ok' } }] }
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => reply }))
    const proxy = new LlmProxy(fetch, {})
    const body = { model: 'deploy-1', messages: [{ role: 'user', content: 'hi' }], tools: [] }
    await expect(proxy.call({ provider: 'azure', body, endpoint: 'https://res.openai.azure.com' })).rejects.toThrow(/No API key/)
    proxy.setKey('azure', 'k')
    expect(await proxy.call({ provider: 'azure', body, endpoint: 'https://res.openai.azure.com' })).toEqual(reply)
    const [url, init] = fetch.mock.calls[0] as unknown as [string, { headers: Record<string, string>; body: string }]
    expect(url).toBe('https://res.openai.azure.com/openai/v1/chat/completions')
    expect(init.headers['api-key']).toBe('k')
    expect(JSON.parse(init.body)).toEqual(body)
    await expect(proxy.call({ provider: 'azure', body, endpoint: 'https://evil.example' })).rejects.toThrow(/Not an Azure/)
    await expect(proxy.call({ provider: 'openai', body: { ...body, stream: true } })).rejects.toThrow(/Streaming/)
    await expect(proxy.call({ provider: 'evil', body })).rejects.toThrow(/Unknown LLM provider/)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('takes a provider URL override only from the main process environment', () => {
    expect(providerUrl('local', { CREAMYMUSIC_LLM_URL_LOCAL: 'http://127.0.0.1:9/v1' })).toBe('http://127.0.0.1:9/v1')
    expect(providerUrl('local', { CREAMYMUSIC_LLM_URL_LOCAL: 'file:///etc/passwd' })).toBe('http://localhost:1234/v1/chat/completions')
  })
})

describe('osc target', () => {
  it('takes IP addresses and localhost only, with a valid port', () => {
    expect(checkTarget({ host: '127.0.0.1', port: 57120 })).toEqual({ host: '127.0.0.1', port: 57120 })
    expect(checkTarget({ host: '::1', port: 57120 })).toEqual({ host: '::1', port: 57120 })
    expect(() => checkTarget({ host: 'example.com', port: 57120 })).toThrow(/IP address/)
    expect(() => checkTarget({ host: '127.0.0.1', port: 70000 })).toThrow(/port/)
  })
})
