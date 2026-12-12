import { defineConfig } from '@playwright/test'

// Launches the packaged app (npm run desktop:build first). One worker: every test starts its own copy of
// the app, and the OSC test binds UDP 57120.
export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.pw.ts',
  workers: 1,
  timeout: 60_000,
  globalSetup: './e2e/global-setup.ts',
  // B-105: the json report of the last run, and failed-<time>.json for every run that did not pass.
  reporter: [['list'], ['json', { outputFile: 'e2e-reports/last.json' }], ['./e2e/failure-report.ts']],
})
