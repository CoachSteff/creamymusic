// The renderer's Content Security Policy, sent as a header by the app:// protocol handler.
//
// connect-src is 'self' only: the page cannot reach an LLM provider or any other origin directly, so every
// model call goes through llm:request in the main process.
// 'unsafe-eval' is there because ajv compiles the pattern-tree validators with new Function at load time;
// precompiled validators (B-063) will let it go.

import { createHash } from 'node:crypto'

/** sha256 sources for the inline <script> blocks in an HTML page, so script-src needs no 'unsafe-inline'. */
export function inlineScriptHashes(html: string): string[] {
  const out: string[] = []
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    out.push(`'sha256-${createHash('sha256').update(m[1]!, 'utf8').digest('base64')}'`)
  }
  return out
}

export function contentSecurityPolicy(scriptHashes: string[] = []): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-eval' ${scriptHashes.join(' ')}`.trim(),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "worker-src 'self'",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}
