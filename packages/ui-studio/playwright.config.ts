import { defineConfig, devices } from '@playwright/test'

// The studio's dev server on its own port, 4150 (block 4150-4159 in ~/Developer/PORTS.md).
// STUDIO_PORT picks another port from that block when parallel worktrees run their tests at once.
const port = Number(process.env.STUDIO_PORT ?? 4150)

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  // Builds dist-e2e/ for csp.pw.ts (B-063).
  globalSetup: './e2e/build-for-csp.ts',
  fullyParallel: true,
  // Every run leaves a report in e2e-report/ (git-ignored), so a flake names its test (B-100).
  reporter: [
    ['list'],
    ['json', { outputFile: 'e2e-report/results.json' }],
    ['html', { outputFolder: 'e2e-report/html', open: 'never' }],
  ],
  use: { baseURL: `http://localhost:${port}` },
  webServer: {
    // --force rebuilds the dependency cache from a full scan at start. A cache kept from before a new
    // (lazily imported) dependency would otherwise be found mid-run, and Vite then reloads every page (B-100).
    command: `npx vite --port ${port} --strictPort --force`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
