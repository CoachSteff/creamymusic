// Code in, sound out: the editor, Play and Stop, and the parser's error when the code does not parse.
// A failed evaluation keeps the last good pattern playing. `live` shares the code with the step grid (B-022):
// a grid edit lands in the editor through it and swaps the playing pattern without stopping.

import { query, r, type PatternNode } from '@creamymusic/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { evaluate } from '../transport/evaluate.ts'
import { Transport } from '../transport/transport.ts'
import { EditorTabs } from '../tabs/EditorTabs.tsx'
import type { LiveCode } from '../grid/live.ts'
import { MONO } from './CodeEditor.tsx'
import { soundingHighlight, spanIndex, type PlayingCode } from './highlight.ts'
import { runStudioAgent } from '../agent/host.ts'

const INITIAL = '"bd hh sd hh"'

export function LivePanel({ live }: { live: LiveCode }) {
  const transport = useRef<Transport>(null)
  transport.current ??= new Transport()
  const code = useRef(INITIAL)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [samples, setSamples] = useState(transport.current.samples)
  useEffect(() => {
    const t = transport.current!
    t.onSamples = setSamples
    setSamples(t.samples)
    return () => { t.onSamples = undefined }
  }, [])
  const playingCode = useRef<PlayingCode>(undefined)
  const playedNode = useRef<PatternNode>(undefined)
  const highlight = useRef<ReturnType<typeof soundingHighlight>>(null)
  highlight.current ??= soundingHighlight({
    code: () => playingCode.current,
    active: () => transport.current!.soundingNodes(),
  })

  useEffect(() => {
    live.onEdit = ({ code: text, node, offset }) => {
      code.current = text
      setError(null)
      if (!transport.current!.playing) return
      playingCode.current = { text, spans: spanIndex(node, offset) }
      playedNode.current = node
      void transport.current!.play(node)
    }
    const debug = window.__creamDebug
    if (debug) {
      debug.gridOps = () => [...live.applied]
      debug.playedEvents = (cycles) => {
        const node = playedNode.current
        return node ? query(node, r(0), r(cycles)).map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`) : []
      }
      // An agent run against recorded model replies, no network: each llm.call answers with the next reply.
      debug.runAgent = async ({ provider, model, prompt, replies }) => {
        const queue = [...replies]
        let requests = 0
        const run = await runStudioAgent(live, {
          provider: { id: provider, model },
          prompt,
          llm: {
            call: async () => {
              requests++
              if (!queue.length) throw new Error('no recorded reply left')
              return queue.shift()
            },
          },
        })
        const results = run.messages.flatMap((m) => (m.role === 'tool' ? m.results.map(({ name, isError, content }) => ({ name, isError, content })) : []))
        return { status: run.status, text: run.text, steps: run.steps, error: run.error, requests, results }
      }
    }
    return () => {
      live.onEdit = undefined
      if (debug) {
        delete debug.gridOps
        delete debug.playedEvents
        delete debug.runAgent
      }
    }
  }, [live])

  const run = useCallback((text: string) => {
    code.current = text
    // The grid's tree keeps its node ids from edit to edit; it is used when the code is still what it printed.
    const shared = live.snapshot()
    const result = shared.code === text ? shared.evaluation : evaluate(text)
    if (!result.ok) {
      setError(`Line ${result.line}, column ${result.column}: ${result.reason}`)
      return
    }
    setError(null)
    playingCode.current = { text, spans: spanIndex(result.node, result.offset) }
    setPlaying(true)
    playedNode.current = result.node
    transport.current!.play(result.node).catch((e: unknown) => {
      setPlaying(false)
      setError(`Audio could not start: ${e instanceof Error ? e.message : String(e)}`)
    })
  }, [live])

  const stop = useCallback(() => {
    transport.current!.stop()
    setPlaying(false)
  }, [])

  // What the agent's StudioHost drives (B-102): the same Play and Stop as the buttons.
  useEffect(() => {
    const t = transport.current!
    live.controls = {
      play: () => {
        const { evaluation } = live.snapshot()
        if (!evaluation.ok) throw new Error(`the code does not evaluate (line ${evaluation.line}, column ${evaluation.column}: ${evaluation.reason})`)
        run(code.current)
      },
      stop,
      getTempo: () => t.tempo,
      setTempo: (cps) => t.setTempo(cps),
      listSamples: () => t.sampleList(),
    }
    return () => void (live.controls = undefined)
  }, [live, run, stop])

  return (
    <section aria-label="Live code" className="my-6 flex max-w-3xl flex-col gap-3">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => run(code.current)}
          className="rounded-md bg-[var(--cm-accent)] px-4 py-1.5 font-medium text-[var(--cm-on-accent)]"
        >
          Play
        </button>
        <button
          type="button"
          onClick={stop}
          className="rounded-md border border-[var(--cm-border-strong)] px-4 py-1.5 text-[var(--cm-fg)]"
        >
          Stop
        </button>
        <span data-testid="transport-status" className="text-sm text-[var(--cm-fg-soft)]">
          {playing ? 'Playing' : 'Stopped'}
          {samples === 'loading' && ' · Loading samples, drums play as synths'}
          {samples === 'failed' && ' · Samples did not load, drums play as synths'}
          {' · Ctrl+Enter to play, Ctrl+. to stop'}
        </span>
      </div>
      <EditorTabs
        initial={INITIAL}
        onRun={run}
        onStop={stop}
        onChange={(text) => {
          code.current = text
          live.setCode(text)
        }}
        onEditor={(write) => (live.write = write)}
        extensions={[highlight.current]}
      />
      {error && (
        <p role="alert" data-testid="editor-error" style={{ fontFamily: MONO }} className="text-sm text-[var(--cm-error)]">
          {error}
        </p>
      )}
    </section>
  )
}
