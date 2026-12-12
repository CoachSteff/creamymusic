// Code in, sound out: the editor, Play and Stop, and the parser's error when the code does not parse.
// A failed evaluation keeps the last good pattern playing.

import { useCallback, useEffect, useRef, useState } from 'react'
import { evaluate } from '../transport/evaluate.ts'
import { Transport } from '../transport/transport.ts'
import { EditorTabs } from '../tabs/EditorTabs.tsx'
import { MONO } from './CodeEditor.tsx'
import { soundingHighlight, spanIndex, type PlayingCode } from './highlight.ts'

const INITIAL = '"bd hh sd hh"'

export function LivePanel() {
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
  const highlight = useRef<ReturnType<typeof soundingHighlight>>(null)
  highlight.current ??= soundingHighlight({
    code: () => playingCode.current,
    active: () => transport.current!.soundingNodes(),
  })

  const run = useCallback((text: string) => {
    code.current = text
    const result = evaluate(text)
    if (!result.ok) {
      setError(`Line ${result.line}, column ${result.column}: ${result.reason}`)
      return
    }
    setError(null)
    playingCode.current = { text, spans: spanIndex(result.node, result.offset) }
    setPlaying(true)
    transport.current!.play(result.node).catch((e: unknown) => {
      setPlaying(false)
      setError(`Audio could not start: ${e instanceof Error ? e.message : String(e)}`)
    })
  }, [])

  const stop = useCallback(() => {
    transport.current!.stop()
    setPlaying(false)
  }, [])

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
        onChange={(text) => (code.current = text)}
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
