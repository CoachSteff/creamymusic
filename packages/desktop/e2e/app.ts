import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron, expect, type ElectronApplication, type Page } from '@playwright/test'

declare global {
  interface Window {
    __creamDebug?: {
      scheduled: number
      playing: boolean
      level(): number
      worklet(): Promise<{ frames: Record<string, number>; played: Record<string, number>; peak: number }>
      audioReady: boolean
      audioTime: number
      eventTimes: number[]
      sampleFailures: string[]
      samples: 'loading' | 'ready' | 'failed'
      decodeTiming: { worker: boolean; timedOut: boolean }
    }
  }
}

export const executable = join(
  import.meta.dirname,
  '../build/out/Creamymusic-darwin-arm64/Creamymusic.app/Contents/MacOS/Creamymusic',
)

/**
 * Launches the packaged app; run `npm run desktop:build` first. B-110: every launch gets its own fresh profile
 * in a temp folder (`--user-data-dir`), so tests never touch ~/Library/Application Support/Creamymusic and two
 * runs can share the machine. Call `close()` rather than `app.close()`: it ends the app, then removes the
 * folder and checks it is gone.
 *
 * `close()` kills the app instead of quitting it. A graceful quit flushes the profile to disk (sampled: a
 * ThreadPoolBackgroundWorker in fsync, and the DIPS database close alone took 8.8 s), and with two runs and other
 * work on the disk those flushes stalled app.close() for 10-67 s, past the 60 s test timeout. The profile is
 * deleted straight after, so nothing is lost by not flushing it.
 */
export async function launch(
  env: Record<string, string> = {},
): Promise<{ app: ElectronApplication; page: Page; userData: string; close(): Promise<void> }> {
  if (!existsSync(executable)) throw new Error(`No packaged app at ${executable}; run npm run desktop:build`)
  // realpath: os.tmpdir() on macOS is under /var, a symlink to /private/var.
  const userData = realpathSync(mkdtempSync(join(process.env.CREAMYMUSIC_E2E_TMP ?? tmpdir(), 'creamymusic-e2e-')))
  const remove = () => rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  let app: ElectronApplication
  try {
    app = await _electron.launch({
      executablePath: executable,
      // B-208: no test may sound on the Mac's speakers. --mute-audio mutes Chromium's output from the start.
      args: [`--user-data-dir=${userData}`, '--mute-audio'],
      env: { ...process.env, ...env } as Record<string, string>,
    })
  } catch (error) {
    remove()
    throw error
  }
  const close = async () => {
    try {
      const main = app.process()
      if (main.exitCode === null && main.signalCode === null) {
        const exited = new Promise((resolve) => main.once('exit', resolve))
        main.kill('SIGKILL')
        await exited
      }
      // Chromium's helpers (GPU, renderer, network) exit once the main process is gone; wait for every process
      // still using this profile before removing it.
      while (spawnSync('pgrep', ['-f', `--user-data-dir=${userData}`]).status === 0) {
        await new Promise((r) => setTimeout(r, 100))
      }
    } finally {
      remove()
    }
    expect(existsSync(userData), `the temp profile ${userData} is removed after close`).toBe(false)
  }
  try {
    const seen = await app.evaluate(({ app }) => app.getPath('userData'))
    expect(realpathSync(seen), "the app's userData is this launch's temp folder").toBe(userData)
    const page = await app.firstWindow()
    await page.waitForLoadState('domcontentloaded')
    // B-208, belt and braces: mute every window's web contents too, and check it took.
    const muted = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((w) => (w.webContents.setAudioMuted(true), w.webContents.isAudioMuted())),
    )
    expect(muted.length > 0 && muted.every(Boolean), 'every app window is muted').toBe(true)
    return { app, page, userData, close }
  } catch (error) {
    await close().catch(() => {})
    throw error
  }
}
