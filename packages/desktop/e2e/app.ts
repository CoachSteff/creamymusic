import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { _electron, type ElectronApplication, type Page } from '@playwright/test'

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

/** Launches the packaged app; run `npm run desktop:build` first. */
export async function launch(env: Record<string, string> = {}): Promise<{ app: ElectronApplication; page: Page }> {
  if (!existsSync(executable)) throw new Error(`No packaged app at ${executable}; run npm run desktop:build`)
  const app = await _electron.launch({ executablePath: executable, env: { ...process.env, ...env } as Record<string, string> })
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  return { app, page }
}
