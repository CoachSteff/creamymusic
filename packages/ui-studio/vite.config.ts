import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Ports from the cream block 4150–4159 in ~/Developer/PORTS.md.
// Two entries: the studio (index.html) and the Astryx specimen (specimen.html, B-015).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 4150, strictPort: true },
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
