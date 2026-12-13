// The studio's side of the agent (B-102): agent-brain's StudioHost over the shared LiveCode store and the
// transport the live panel lends it. A valid apply_operation lands in the editor like a grid click and swaps a
// playing pattern; a whole run is one undo step (LiveCode.group). agent-brain itself (with the offline renderer
// and the analyser) is loaded only when a run starts, so it stays out of the studio's first load.

import { makeDocument } from '@creamymusic/core'
import { PrintError } from '@creamymusic/mini'
import type { AgentRun, RunAgentOptions, StudioHost } from '@creamymusic/agent-brain'
import type { LiveCode, LiveControls } from '../grid/live.ts'

function controls(live: LiveCode): LiveControls {
  if (!live.controls) throw new Error('the studio transport is not ready yet')
  return live.controls
}

export function studioHost(live: LiveCode): StudioHost {
  return {
    getDocument() {
      const { evaluation } = live.snapshot()
      if (!evaluation.ok) throw new Error(`the code does not evaluate (line ${evaluation.line}, column ${evaluation.column}: ${evaluation.reason})`)
      return makeDocument(evaluation.node)
    },
    setDocument(doc) {
      // The song lives in the code, so a tree mini-notation cannot write (rev and every have no syntax yet, B-114)
      // is refused before anything changes: the code, the panels and the playing pattern stay as they were.
      try {
        live.replace(doc.root, 'agent')
      } catch (e) {
        if (e instanceof PrintError) throw new Error(`the operation was not applied: ${e.message}. Use only what mini-notation can write.`)
        throw e
      }
    },
    play: () => controls(live).play(),
    stop: () => controls(live).stop(),
    getTempo: () => controls(live).getTempo(),
    setTempo: (cps) => controls(live).setTempo(cps),
    listSamples: () => controls(live).listSamples(),
  }
}

/** Runs the agent on the live code; everything it changes is one undo step. */
export async function runStudioAgent(live: LiveCode, options: Omit<RunAgentOptions, 'host'>): Promise<AgentRun> {
  const { runAgent } = await import('@creamymusic/agent-brain')
  return live.group(() => runAgent({ ...options, host: studioHost(live) }))
}
