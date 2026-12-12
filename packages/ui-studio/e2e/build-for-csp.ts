// Playwright global setup (B-063): builds the studio once per run into dist-e2e/, which csp.pw.ts serves
// under a strict Content Security Policy. The dev server cannot show this: Vite's dev client injects scripts.
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

export const CSP_DIST = fileURLToPath(new URL('../dist-e2e', import.meta.url))

export default async function buildForCsp() {
  await build({
    root: fileURLToPath(new URL('..', import.meta.url)),
    logLevel: 'warn',
    build: { outDir: CSP_DIST, emptyOutDir: true },
  })
}
