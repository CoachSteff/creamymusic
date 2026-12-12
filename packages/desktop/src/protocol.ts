// Serves the built studio from app://creamymusic/ instead of file:// (Electron security checklist), with the
// CSP as a response header.

import { readFile } from 'node:fs/promises'
import { extname, isAbsolute, relative, resolve } from 'node:path'
import { contentSecurityPolicy, inlineScriptHashes } from './csp.ts'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
}

/** The file under `root` that an app:// URL names, or undefined when it would escape `root`. */
export function resolveAppPath(root: string, url: string): string | undefined {
  const { host, pathname } = new URL(url)
  if (host !== 'creamymusic') return undefined
  const path = resolve(root, `.${decodeURIComponent(pathname === '/' ? '/index.html' : pathname)}`)
  const rel = relative(root, path)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) return undefined
  return path
}

export function appProtocolHandler(root: string) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'GET') return new Response('Method not allowed', { status: 405 })
    const path = resolveAppPath(root, request.url)
    if (!path) return new Response('Not found', { status: 404 })
    let body: Buffer
    try {
      body = await readFile(path)
    } catch {
      return new Response('Not found', { status: 404 })
    }
    const type = TYPES[extname(path)] ?? 'application/octet-stream'
    const hashes = type.startsWith('text/html') ? inlineScriptHashes(body.toString('utf8')) : []
    return new Response(new Uint8Array(body), {
      headers: {
        'content-type': type,
        'content-security-policy': contentSecurityPolicy(hashes),
        'x-content-type-options': 'nosniff',
      },
    })
  }
}
