// The llm:request proxy (ADR-003, ADR-005): the renderer hands the main process a request, and only the
// main process talks to the provider. The page's CSP has no provider origin in connect-src.

import { providers, type LlmProviderId, type LlmRequest } from '@creamymusic/platform'

type Fetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

const PROVIDERS = Object.keys(providers) as LlmProviderId[]
const ROLES = new Set(['system', 'user', 'assistant'])

export function isProvider(p: unknown): p is LlmProviderId {
  return typeof p === 'string' && (PROVIDERS as string[]).includes(p)
}

/** Rejects anything that is not a well-formed LlmRequest, so the renderer cannot smuggle other fields through. */
export function checkRequest(r: unknown): LlmRequest {
  const q = r as Partial<LlmRequest> | null
  if (!q || !isProvider(q.provider)) throw new Error('Unknown LLM provider')
  if (typeof q.model !== 'string' || q.model.length === 0) throw new Error('LLM request needs a model')
  if (!Array.isArray(q.messages) || q.messages.length === 0) throw new Error('LLM request needs messages')
  const messages = q.messages.map((m) => {
    if (!m || !ROLES.has(m.role) || typeof m.content !== 'string') throw new Error('Malformed LLM message')
    return { role: m.role, content: m.content }
  })
  if (q.maxTokens !== undefined && (!Number.isInteger(q.maxTokens) || q.maxTokens < 1)) {
    throw new Error('maxTokens must be a positive integer')
  }
  return { provider: q.provider, model: q.model, messages, maxTokens: q.maxTokens }
}

/**
 * The URL for a provider. CREAMYMUSIC_LLM_URL_<PROVIDER> overrides it, which the e2e test uses to point the
 * app at a local stub server; it is read from the main process's environment, never from the renderer.
 */
export function providerUrl(provider: LlmProviderId, env: Record<string, string | undefined>): string {
  const override = env[`CREAMYMUSIC_LLM_URL_${provider.toUpperCase()}`]
  if (override && /^https?:\/\//.test(override)) return override
  return providers[provider].url
}

export class LlmProxy {
  private keys = new Map<LlmProviderId, string>()
  private fetch: Fetch
  private env: Record<string, string | undefined>

  constructor(fetch: Fetch, env: Record<string, string | undefined>) {
    this.fetch = fetch
    this.env = env
  }

  // Keys live in main-process memory only; persisting them with safeStorage is later work (ADR-003).
  setKey(provider: unknown, key: unknown) {
    if (!isProvider(provider) || typeof key !== 'string' || key.length === 0) throw new Error('Bad key request')
    this.keys.set(provider, key)
  }
  hasKey(provider: unknown) {
    return isProvider(provider) && this.keys.has(provider)
  }
  forgetKey(provider: unknown) {
    if (isProvider(provider)) this.keys.delete(provider)
  }

  async complete(raw: unknown): Promise<string> {
    const request = checkRequest(raw)
    const spec = providers[request.provider]
    const key = this.keys.get(request.provider)
    if (spec.needsKey && !key) throw new Error(`No API key stored for ${request.provider}`)
    const res = await this.fetch(providerUrl(request.provider, this.env), {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...spec.headers(key) },
      body: JSON.stringify(spec.body(request)),
      signal: AbortSignal.timeout(120_000),
    })
    if (!res.ok) throw new Error(`${request.provider} answered ${res.status}`)
    return spec.text(await res.json())
  }
}
