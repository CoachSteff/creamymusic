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
      worklet(): Promise<{ frames: Record<string, number>; played: Record<string, number> }>
      sampleFailures: string[]
      samples: 'loading' | 'ready' | 'failed'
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
 * runs can share the machine. Call `close()` rather than `app.close()`: it quits the app, then removes the
 * folder and checks it is gone.
 */
export async function launch(
  env: Record<string, string> = {},
): Promise<{ app: ElectronApplication; page: Page; userData: string; close(): Promise<void> }> {
  if (!existsSync(executable)) throw new Error(`No packaged app at ${executable}; run npm run desktop:build`)
  // realpath: os.tmpdir() on macOS is under /var, a symlink to /private/var.
  const userData = realpathSync(mkdtempSync(join(tmpdir(), 'creamymusic-e2e-')))
  const remove = () => rmSync(userData, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  let app: ElectronApplication
  try {
    app = await _electron.launch({
      executablePath: executable,
      args: [`--user-data-dir=${userData}`],
      env: { ...process.env, ...env } as Record<string, string>,
    })
  } catch (error) {
    remove()
    throw error
  }
  const close = async () => {
    try {
      await app.close()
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
    return { app, page, userData, close }
  } catch (error) {
    await close().catch(() => {})
    throw error
  }
}
