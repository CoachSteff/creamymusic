import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter'

// B-105: when a run does not pass, write e2e-reports/failed-<time>.json naming every test that did not
// pass, including tests that never started (a crashed worker, a failed hook, an interrupted run), so a
// short "8 passed" summary can always be traced to the missing test.
export const reportDir = join(import.meta.dirname, '../e2e-reports')

export default class FailureReport implements Reporter {
  private suite?: Suite
  private started = 0
  private output: string[] = []

  onBegin(_config: unknown, suite: Suite) {
    this.suite = suite
    this.started = Date.now()
  }

  onStdErr(chunk: string | Buffer, test?: TestCase) {
    this.output.push(`${test ? `[${test.title}] ` : ''}${chunk.toString()}`.slice(0, 2000))
  }

  onError(error: { message?: string }) {
    this.output.push(`global error: ${error.message ?? ''}`.slice(0, 4000))
  }

  async onEnd(result: FullResult) {
    const tests = this.suite?.allTests() ?? []
    const notPassed = tests.filter((t) => t.outcome() !== 'expected')
    if (result.status === 'passed' && notPassed.length === 0) return
    const last = (t: TestCase): TestResult | undefined => t.results.at(-1)
    const report = {
      status: result.status,
      durationMs: Date.now() - this.started,
      total: tests.length,
      passed: tests.length - notPassed.length,
      notPassed: notPassed.map((t) => ({
        test: `${t.location.file.split('/').at(-1)} › ${t.title}`,
        outcome: t.results.length ? last(t)!.status : 'did not run',
        durationMs: last(t)?.duration,
        workerIndex: last(t)?.workerIndex,
        errors: (last(t)?.errors ?? []).map((e) => (e.message ?? e.value ?? '').slice(0, 4000)),
      })),
      stderr: this.output.slice(-50),
    }
    mkdirSync(reportDir, { recursive: true })
    const file = join(reportDir, `failed-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
    writeFileSync(file, JSON.stringify(report, null, 2))
    console.log(`\nNot passed (${notPassed.length}): ${report.notPassed.map((n) => `${n.test} [${n.outcome}]`).join('; ')}\nReport: ${file}`)
  }

  printsToStdio() {
    return false
  }
}
