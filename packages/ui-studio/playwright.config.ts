import { availableParallelism } from 'node:os'
import { defineConfig, devices } from '@playwright/test'

// The studio's dev server on its own port, 4150 (block 4150-4159 in ~/Developer/PORTS.md).
// STUDIO_PORT picks another port from that block when parallel worktrees run their tests at once.
const port = Number(process.env.STUDIO_PORT ?? 4150)
// One folder per run under e2e-report/runs/ keeps its json and the traces of its failures, so a flake still has
// its evidence after the next run (B-100). Set once in the main process; workers inherit it.
// B-208: the dev server and the CSP build both read this, so the studio sends silence to the speakers in every
// browser. Chromium is also launched with --mute-audio. Set VITE_CREAM_SILENT=0 to hear a run.
process.env.VITE_CREAM_SILENT ??= '1'
const run = (process.env.CREAM_E2E_RUN ??= new Date().toISOString().replace(/[:.]/g, '-'))

// Workers: a third of the logical CPUs, at least 1 (6 on an 18-CPU Mac). Playwright's default, half,
// starves itself on a loaded machine: each worker drives a multi-process browser beside the dev server (B-127).
// E2E_WORKERS=<n> overrides it; Playwright's own --workers flag still wins over both.
function workers(): number {
  const raw = process.env.E2E_WORKERS
  if (raw === undefined || raw === '') return Math.max(1, Math.floor(availableParallelism() / 3))
  if (!/^\d+$/.test(raw.trim()) || Number(raw) < 1) {
    throw new Error(`E2E_WORKERS must be a whole number of 1 or more, got "${raw}"`)
  }
  return Number(raw)
}

function plainStart(domain: string) {
  return { name: 'creamymusic-plain-start', value: '1', domain, path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' as const }
}

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  // Builds dist-e2e/ for csp.pw.ts (B-063).
  globalSetup: './e2e/build-for-csp.ts',
  fullyParallel: true,
  workers: workers(),
  // Every run leaves a report in e2e-report/ (git-ignored), so a flake names its test (B-100).
  outputDir: `e2e-report/runs/${run}/test-results`,
  reporter: [
    ['list'],
    ['json', { outputFile: 'e2e-report/results.json' }],
    ['json', { outputFile: `e2e-report/runs/${run}/results.json` }],
    ['html', { outputFolder: 'e2e-report/html', open: 'never' }],
  ],
  // No service worker, except in the specs that test it (samples.pw.ts, sample-loading.pw.ts allow it again):
  // under the worker a dev-server page load costs about 1.4x one without it (B-142).
  // B-213: a first visit opens the starter song, but the specs were written for the plain single tab ("bd hh sd hh"),
  // so every context gets the cookie that asks for it (src/library/starter.ts). A cookie survives the specs'
  // localStorage.clear(); the starter spec opts out with an empty storageState. 127.0.0.1 is csp.pw.ts's server.
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    serviceWorkers: 'block',
    storageState: { cookies: ['localhost', '127.0.0.1'].map(plainStart), origins: [] },
  },
  webServer: {
    // --force rebuilds the dependency cache from a full scan at start. A cache kept from before a new
    // (lazily imported) dependency would otherwise be found mid-run, and Vite then reloads every page (B-100).
    command: `npx vite --port ${port} --strictPort --force`,
    url: `http://localhost:${port}`,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--mute-audio'] } } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
})
