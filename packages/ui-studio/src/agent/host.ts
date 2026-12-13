// The studio's side of the agent (B-102): agent-brain's StudioHost over the shared LiveCode store and the
// transport the live panel lends it. A valid apply_operation lands in the editor like a grid click and swaps a
// playing pattern; a whole run is one undo step (LiveCode.group). agent-brain itself (with the offline renderer
// and the analyser) is loaded only when a run starts, so it stays out of the studio's first load.

import { makeDocument } from '@creamymusic/core'
import { PrintError } from '@creamymusic/mini'
import type { AgentRun, RunAgentOptions, StudioHost } from '@creamymusic/agent-brain'
import type { Midi, MidiConnection } from '@creamymusic/platform'
import type { LiveCode, LiveControls } from '../grid/live.ts'

function controls(live: LiveCode): LiveControls {
  if (!live.controls) throw new Error('the studio transport is not ready yet')
  return live.controls
}

/**
 * `midi`: the platform's MIDI layer for the MIDI tools (B-151); connecting is where a browser may ask permission.
 * One host serves one run, which connects once, on its first MIDI tool call (B-164); a failed connect is tried again.
 */
export function studioHost(live: LiveCode, midi?: Midi): StudioHost {
  let connection: Promise<MidiConnection> | undefined
  const connect = (m: Midi) => {
    connection ??= m.connect().catch((e: unknown) => {
      connection = undefined
      throw e
    })
    return connection
  }
  return {
    getDocument() {
      // The tab the run started in, also while the user has another tab open (B-135).
      const { evaluation } = live.runSnapshot()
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
    // The run's own tab plays, also while the user has another tab open (B-141).
    play: () => controls(live).play(live.runSnapshot()),
    stop: () => controls(live).stop(),
    getTempo: () => controls(live).getTempo(),
    setTempo: (cps) => controls(live).setTempo(cps),
    listSamples: () => controls(live).listSamples(),
    ...(midi && { midi: () => connect(midi) }),
  }
}

/**
 * Runs the agent on the live code of the shown tab; everything it changes in that tab is one undo step. Once that
 * tab or its song is closed, the run stops: its tool calls answer with an error and its model request fails.
 */
export async function runStudioAgent(live: LiveCode, options: Omit<RunAgentOptions, 'host'> & { midi?: Midi }): Promise<AgentRun> {
  const { midi, ...rest } = options
  const { runAgent } = await import('@creamymusic/agent-brain')
  const check = () => {
    if (live.stopped) throw new Error(live.stopped)
  }
  const llm: RunAgentOptions['llm'] = {
    call: async (request) => {
      check()
      // Once the run's tab or song is closed, a pending request is given up at once (B-139).
      const signal = live.stopSignal
      const stopped = new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(new Error(live.stopped)), { once: true }))
      const reply = await Promise.race([rest.llm.call(request), stopped])
      check()
      return reply
    },
  }
  return live.group(() => runAgent({ ...rest, llm, host: studioHost(live, midi) }))
}
