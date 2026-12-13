import { spawn } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// B-105: macOS starts MIDIServer for the first CoreMIDI client and stops it soon after the last one quits.
// Every test launches and closes its own app, so without a client in between, the MIDI test's app can meet a
// server that is shutting down (Chromium's MIDI init then fails for that app's whole life with
// InvalidStateError) or one that has not yet found its devices (Web MIDI lists nothing). Under load both
// windows grow. A small JXA process holds one CoreMIDI client open for the run, so the server stays up and
// warm. It reads the destination count once a second; when its stderr pipe closes (the runner died),
// the next write kills it with SIGPIPE.
const holder = `ObjC.import('CoreMIDI'); while (true) { console.log(String($.MIDIGetNumberOfDestinations())); delay(1) }`

export default async function globalSetup() {
  // B-110: each launch's temp profile goes under one folder per run, which teardown removes. That catches the
  // profiles of tests Playwright killed on a timeout (their finally never ran) and never touches another run's.
  const runDir = realpathSync(mkdtempSync(join(tmpdir(), 'creamymusic-e2e-run-')))
  process.env.CREAMYMUSIC_E2E_TMP = runDir
  const removeRunDir = () => rmSync(runDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  if (process.platform !== 'darwin') return removeRunDir
  const child = spawn('osascript', ['-l', 'JavaScript', '-e', holder], { stdio: ['ignore', 'ignore', 'pipe'] })
  // Wait until the count has held for three reads, so the server has found its devices before the first test.
  const counts: string[] = []
  try {
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('exit', (code) => reject(new Error(`The CoreMIDI holder exited early (code ${code})`)))
      child.stderr.on('data', (chunk: Buffer) => {
        counts.push(...chunk.toString().split('\n').filter(Boolean))
        const last = counts.slice(-3)
        if (last.length === 3 && last.every((c) => c === last[0])) resolve()
      })
    })
  } catch (error) {
    removeRunDir()
    throw error
  }
  child.removeAllListeners('exit')
  return () => {
    child.kill()
    removeRunDir()
  }
}
