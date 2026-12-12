import { defineConfig, devices } from '@playwright/test'

// The studio's dev server on its own port, 4150 (block 4150-4159 in ~/Developer/PORTS.md).
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:4150' },
  webServer: {
    command: 'npx vite --port 4150 --strictPort',
    url: 'http://localhost:4150',
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
