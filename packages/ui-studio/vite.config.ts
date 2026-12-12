import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Ports from the cream block 4150–4159 in ~/Developer/PORTS.md.
// Two entries: the studio (index.html) and the Astryx specimen (specimen.html, B-015).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // dist-e2e/ is the CSP build that e2e's globalSetup writes; the dev server need not watch it (B-100).
  server: { port: 4150, strictPort: true, watch: { ignored: ['**/dist-e2e/**'] } },
  preview: { port: 4151, strictPort: true },
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        specimen: resolve(import.meta.dirname, 'specimen.html'),
      },
    },
  },
})
