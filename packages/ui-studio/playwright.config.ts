import { defineConfig, devices } from '@playwright/test'

// The studio's dev server on its own port, 4150 (block 4150-4159 in ~/Developer/PORTS.md).
// STUDIO_PORT picks another port from that block when parallel worktrees run their tests at once.
const port = Number(process.env.STUDIO_PORT ?? 4150)

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  fullyParallel: true,
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    command: `npx vite --port ${port} --strictPort`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
