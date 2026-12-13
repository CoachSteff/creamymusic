// Code in, sound out: the editor, Play and Stop, and the parser's error when the code does not parse.
// A failed evaluation keeps the last good pattern playing. `live` shares the code with the step grid (B-022):
// a grid edit lands in the editor through it and swaps the playing pattern without stopping.
// B-075: it shows the open song of the library. Opening another song stops playback and sets that song's tempo.
// B-109: the transport bar shows that tempo and changes it, while playing too.
// B-212: Play looks pressed while playing; Cmd/Ctrl+Enter and Cmd/Ctrl+. work from every view; a note beside the
// transport says when the code on screen is not what plays.
// B-218: an empty tab shows an example pattern as a placeholder, which is not code and is never saved.
// B-227: the tab strip shows in every canvas view, above the view; B-231: Code takes the canvas's full width too.

import type { EditorState } from '@codemirror/state'
import { placeholder } from '@codemirror/view'
import { arrangementOf, query, r, type PatternNode, type QueryOptions } from '@creamymusic/core'
import type { Midi } from '@creamymusic/platform'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { evaluate, type Evaluation } from '../transport/evaluate.ts'
import { Transport } from '../transport/transport.ts'
import { TempoControl } from '../transport/TempoControl.tsx'
import { EditorTabs, type ClosedTab } from '../tabs/EditorTabs.tsx'
import type { LiveCode } from '../grid/live.ts'
import type { Song } from '../library/model.ts'
import type { ClosedTabs, TabsState } from '../tabs/model.ts'
import { MONO } from './CodeEditor.tsx'
import { soundingHighlight, spanIndex, type PlayingCode } from './highlight.ts'
import { editedText, samplesJustLoaded, statusText, type Edited } from './status.ts'
import { isTextField, modalOpen, modKey, transportKey } from './shortcuts.ts'
import { runStudioAgent } from '../agent/host.ts'
import { runOutOfHistory, songWrite } from '../tabs/write.ts'
import { refKey, tabResolver, type TabLookup, type TabResolver } from '../arrange/resolve.ts'

export const INITIAL = '"bd hh sd hh"'
const CANVAS_VIEW_ID = 'canvas-view'

const holdsArrangement = (code: string) => {
  const result = evaluate(code)
  return result.ok && !!arrangementOf(result.node)
}

const MOD = modKey()
const PLACEHOLDER = `Type a pattern, such as "bd hh sd hh", then press ${MOD}+Enter to play`
const examplePattern = placeholder(PLACEHOLDER)

export type LivePanelProps = {
  live: LiveCode
  song: Song
  /** The EditorStates of `song`'s tabs, by tab id; kept across song switches by the owner. */
  states: Map<string, EditorState>
  /** Every song's closed tabs, one stack per song id; kept across song switches by the owner (B-112). */
  closed: ClosedTabs<ClosedTab>
  onTabs: (songId: string, tabs: TabsState) => void
  onCps: (songId: string, cps: number) => void
  /**
   * Another canvas view (B-076), shown in place of the code editor under Play and Stop. The editor stays mounted
   * but hidden, so its undo history, the grid's writes into it and the playing pattern are untouched.
   */
  view?: ReactNode
  /** The platform's MIDI layer, lent to the agent's MIDI tools (B-151). */
  midi?: Midi
  /** Every song's tabs by song and tab id, so an arrangement's clips play other tabs (B-035). */
  lookup?: (song: string, tab: string) => { code: string; name: string; songName: string } | undefined
}

export function LivePanel({ live, song, states, closed, onTabs, onCps, view, midi, lookup }: LivePanelProps) {
  const latest = useRef({ song, onCps, lookup })
  latest.current = { song, onCps, lookup }
  const transport = useRef<Transport>(null)
  // The open song's tempo is set as soon as the transport exists, before the first commit, so a tempo set
  // through __creamDebug right after load is not overwritten. Tempo changes go to whichever song is open.
  if (!transport.current) {
    const t = (transport.current = new Transport())
    t.setTempo(song.cps, true)
    t.onCps = (cps) => {
      setShownTempo(cps)
      latest.current.onCps(latest.current.song.id, cps)
    }
  }
  // What the tempo control shows; follows every change, from the control, the agent or a song switch.
  const [tempo, setShownTempo] = useState(transport.current.tempo)
  const code = useRef(INITIAL)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [samples, setSamples] = useState(transport.current.samples)
  // "Samples loaded" is said once the loading note has been shown, and stays until the next Play or Stop (B-182).
  const [samplesLoaded, setSamplesLoaded] = useState(false)
  const shownSamples = useRef(samples)
  useEffect(() => {
    const t = transport.current!
    const show = (next: typeof samples) => {
      if (samplesJustLoaded(shownSamples.current, next)) setSamplesLoaded(true)
      shownSamples.current = next
      setSamples(next)
    }
    t.onSamples = show
    show(t.samples)
    return () => { t.onSamples = undefined }
  }, [])
  const opener = useRef<(base: string, say: (name: string) => string) => string>(undefined)
  const shower = useRef<(tab: string) => void>(undefined)
  const playingCode = useRef<PlayingCode>(undefined)
  // The tab whose code plays, as live.tabKey names it; undefined when an agent run plays its own tab (B-141).
  const playingTab = useRef<string>(undefined)
  // Whether the shown code differs from what plays; said beside the transport only while playing (B-212).
  const [edited, setEdited] = useState<Edited | null>(null)
  const checkEdited = useCallback(() => {
    const plays = playingCode.current
    setEdited(!plays || plays.text === live.snapshot().code ? null : playingTab.current === live.tabKey ? 'edited' : 'other')
  }, [live])
  useEffect(() => live.subscribe(checkEdited), [live, checkEdited])
  const playedNode = useRef<PatternNode>(undefined)
  const playedOptions = useRef<QueryOptions & { resolve?: TabResolver }>({})
  // What an arrangement's clips play (B-035): every tab as it is now, read once per Play or edit. The shown tab's
  // code is the live one, which the stored tabs may not have caught up with yet.
  const reader = useCallback((): TabLookup => {
    const { song: open, lookup: find } = latest.current
    const shown = live.tabKey
    return (s, t) =>
      `${s}/${t}` === shown ? live.snapshot().code : find ? find(s, t)?.code : s === open.id ? open.tabs.tabs.find((x) => x.id === t)?.code : undefined
  }, [live])
  const queryOptions = useCallback(
    () => ({ resolve: tabResolver(reader(), latest.current.song.id), base: live.tabKey }),
    [live, reader],
  )
  // B-193: while it plays, an edit in a tab one of its clips plays is heard on the next cycle, as any edit is; the
  // transport goes on. An edit in any other tab leaves the playing pattern as it is.
  const refreshClips = useCallback(() => {
    const t = transport.current!
    const { resolve } = playedOptions.current
    if (!t.playing || !playedNode.current || !resolve) return
    const next = resolve.refresh(reader())
    if (!next) return
    playedOptions.current = { ...playedOptions.current, resolve: next }
    void t.play(playedNode.current, playedOptions.current)
  }, [reader])
  // Typing in the shown tab, and every change to the stored tabs (a hidden tab's write included).
  useEffect(() => live.subscribe(refreshClips), [live, refreshClips])
  useEffect(refreshClips, [song, refreshClips])
  const highlight = useRef<ReturnType<typeof soundingHighlight>>(null)
  highlight.current ??= soundingHighlight({
    code: () => playingCode.current,
    active: () => transport.current!.soundingNodes(),
  })

  // Another song opens: playback stops and its tempo is set. A layout effect, so playback stops in the same task
  // as the switch, before the scheduler's next tick. A Play still starting the audio is stopped too, so the old
  // song never starts (B-202).
  const songId = useRef(song.id)
  useLayoutEffect(() => {
    if (songId.current === song.id) return
    songId.current = song.id
    const t = transport.current!
    if (t.playing || t.starting) {
      t.stop()
      setPlaying(false)
    }
    setError(null)
    t.setTempo(song.cps, true)
    setShownTempo(song.cps)
    // Only the song's identity matters here; its cps changes come from the transport itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.id])

  useEffect(() => {
    live.onEdit = ({ code: text, node, offset, keep }) => {
      code.current = text
      setError(null)
      // A tab just opened and filled (New arrangement): what plays stays, as with any tab switch (B-204).
      if (keep) return
      // Kept while Play is still starting the audio too, so an edit made then is what starts playing (B-192).
      const options = queryOptions()
      if (!transport.current!.edit(node, options)) return
      playingCode.current = { text, spans: spanIndex(node, offset) }
      playingTab.current = live.tabKey
      playedNode.current = node
      playedOptions.current = options
      checkEdited()
    }
    const debug = window.__creamDebug
    if (debug) {
      debug.gridOps = () => [...live.applied]
      debug.playedEvents = (cycles) => {
        const node = playedNode.current
        return node ? query(node, r(0), r(cycles), playedOptions.current).map((e) => `${e.whole.begin}-${e.whole.end} ${e.value}`) : []
      }
      // An agent run against recorded model replies, no network: each llm.call answers with the next reply.
      // With `hold`, that call waits for releaseAgent(), so a test can type or click while the run is open.
      debug.runAgent = async ({ provider, model, prompt, replies, hold }) => {
        const queue = [...replies]
        let requests = 0
        const run = await runStudioAgent(live, {
          midi,
          provider: { id: provider, model },
          prompt,
          llm: {
            call: async () => {
              if (requests === hold) await new Promise<void>((go) => (debug.releaseAgent = go))
              delete debug.releaseAgent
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
        delete debug.releaseAgent
      }
    }
  }, [live, midi, queryOptions, checkEdited])

  const start = useCallback((text: string, result: Extract<Evaluation, { ok: true }>, tab: string | undefined) => {
    setError(null)
    setSamplesLoaded(false)
    playingCode.current = { text, spans: spanIndex(result.node, result.offset) }
    playingTab.current = tab
    checkEdited()
    setPlaying(true)
    playedNode.current = result.node
    playedOptions.current = queryOptions()
    transport.current!.play(result.node, playedOptions.current).catch((e: unknown) => {
      setPlaying(false)
      setError(`Audio could not start: ${e instanceof Error ? e.message : String(e)}`)
    })
  }, [queryOptions, checkEdited])

  const run = useCallback((text: string) => {
    code.current = text
    // The grid's tree keeps its node ids from edit to edit; it is used when the code is still what it printed.
    const shared = live.snapshot()
    const result = shared.code === text ? shared.evaluation : evaluate(text)
    if (!result.ok) {
      setError(`Line ${result.line}, column ${result.column}: ${result.reason}`)
      return
    }
    start(text, result, live.tabKey)
  }, [live, start])

  const stop = useCallback(() => {
    transport.current!.stop()
    setSamplesLoaded(false)
    setPlaying(false)
  }, [])

  // What the agent's StudioHost drives (B-102): the same Play and Stop as the buttons.
  useEffect(() => {
    const t = transport.current!
    live.controls = {
      play: (snap = live.snapshot()) => {
        const { evaluation } = snap
        if (!evaluation.ok) throw new Error(`the code does not evaluate (line ${evaluation.line}, column ${evaluation.column}: ${evaluation.reason})`)
        if (snap === live.snapshot()) run(code.current)
        // An agent run's own tab while another is shown (B-141): its code plays, and the shown tab, its Play
        // button included, stays as it is. Its highlight shows when that tab is shown again.
        else start(snap.code, evaluation, undefined)
      },
      stop,
      getTempo: () => t.tempo,
      setTempo: (cps) => t.setTempo(cps),
      listSamples: () => t.sampleList(),
    }
    live.keys = {
      noteOn: (id, note, instrument, source, velocity) => t.noteOn(id, note, instrument, source, velocity),
      noteOff: (id) => t.noteOff(id),
      onStop: (listener) => t.onStop(listener),
      soundingNotes: () => t.soundingNotes(),
      listSamples: () => t.sampleList(),
    }
    live.playhead = () => (playingCode.current?.text === live.snapshot().code ? t.cycle() : undefined)
    live.mixer = { levels: () => t.trackLevels() }
    live.arrange = {
      sources: () => {
        const { song: open } = latest.current
        return open.tabs.tabs.filter((x) => `${open.id}/${x.id}` !== live.tabKey).map((x) => ({ ref: x.id, name: x.name }))
      },
      name: (ref) => {
        const { song: open, lookup: find } = latest.current
        const key = refKey(ref, live.tabKey, open.id)
        const at = key.indexOf('/')
        const [s, tab] = [key.slice(0, at), key.slice(at + 1)]
        if (s === open.id) return open.tabs.tabs.find((x) => x.id === tab)?.name
        const found = find?.(s, tab)
        return found && `${found.songName} / ${found.name}`
      },
      openTab: (base, say) => opener.current?.(base, say),
      arrangements: () => {
        const { song: open } = latest.current
        return open.tabs.tabs
          .filter((x) => `${open.id}/${x.id}` !== live.tabKey && holdsArrangement(x.code))
          .map((x) => ({ ref: x.id, name: x.name }))
      },
      showTab: (ref) => shower.current?.(ref),
    }
    return () => {
      live.arrange = undefined
      live.mixer = undefined
      live.controls = undefined
      live.keys = undefined
      live.playhead = undefined
    }
  }, [live, run, start, stop])

  // Cmd/Ctrl+Enter plays and Cmd/Ctrl+. stops from every view (B-212). The code editor handles them itself, and
  // a text field keeps its own keys. Prevented here, so the key does not also click or toggle what has the focus.
  // With a modal open they do nothing (B-224): the page behind it is inert, and the key does not click Close either.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const action = transportKey(e)
      if (!action || e.defaultPrevented || isTextField(e.target)) return
      e.preventDefault()
      if (e.repeat || modalOpen()) return
      if (action === 'play') run(code.current)
      else stop()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [run, stop])

  const status = statusText(playing, samples, samplesLoaded, MOD)

  return (
    // Every canvas view takes the canvas's full width (B-119, B-231) and height, the Play row at its top (B-214).
    <section aria-label="Live code" className="cm-live flex flex-col gap-3">
      <div data-testid="transport-row" className="relative flex items-center gap-3">
        {/* While playing, Play takes the pressed-toggle look of the studio, ink on the page colour (B-212). */}
        <button
          type="button"
          aria-pressed={playing}
          onClick={() => run(code.current)}
          className={`rounded-md border px-4 py-1.5 font-medium transition-colors duration-[180ms] ease-[var(--cm-ease)] motion-reduce:transition-none ${
            playing
              ? 'border-[var(--cm-fg)] bg-[var(--cm-fg)] text-[var(--cm-bg)]'
              : 'border-[var(--cm-accent)] bg-[var(--cm-accent)] text-[var(--cm-on-accent)]'
          }`}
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
        {playing && edited && (
          <span
            data-testid="transport-edited"
            title={editedText(edited, MOD)}
            className="min-w-0 shrink truncate rounded-md bg-[var(--cm-accent-soft)] px-2 py-0.5 text-sm text-[var(--cm-fg)]"
          >
            {editedText(edited, MOD)}
          </span>
        )}
        {/* One line, cut with an ellipsis, so a narrow window's layout does not move as the text changes (B-170).
            A polite status region (B-182): the text changes only with Play, Stop and the samples, never per tick.
            It takes the focus, and while focused it shows the whole text under the transport row, over the layout
            rather than moving it. */}
        <div className="h-5 min-w-0 flex-1">
          <span
            data-testid="transport-status"
            role="status"
            tabIndex={0}
            title={status}
            // Firefox scrolls to the line before it unfolds, which can leave the unfolded text below the fold.
            onFocus={(e) => e.currentTarget.scrollIntoView({ block: 'nearest' })}
            className="block truncate text-sm text-[var(--cm-fg-soft)] focus:absolute focus:inset-x-0 focus:top-full focus:z-10 focus:mt-1 focus:whitespace-normal focus:rounded-md focus:bg-[var(--cm-surface)] focus:p-1 focus:shadow-md focus-visible:outline-2 focus-visible:outline-[var(--cm-playhead)]"
          >
            {status}
          </span>
        </div>
        <div className="shrink-0">
          <TempoControl cps={tempo} onCps={(cps) => transport.current!.setTempo(cps)} />
        </div>
      </div>
      {/* Under another view the tabs stay mounted with their editor hidden, the strip above the view (B-227). */}
      <div className={view ? 'contents' : 'cm-live-code flex flex-col gap-3'}>
      <EditorTabs
        hidden={!!view}
        panel={view ? CANVAS_VIEW_ID : undefined}
        onOpener={(open) => void (opener.current = open)}
        onShower={(show) => void (shower.current = show)}
        key={song.id}
        tabs={song.tabs}
        states={states}
        closed={closed}
        song={song.id}
        onTabs={(tabs) => onTabs(song.id, tabs)}
        onRun={run}
        onStop={stop}
        onChange={(text, tab) => {
          code.current = text
          live.setCode(text, `${song.id}/${tab}`)
        }}
        onClose={(tab) => live.closeTab(`${song.id}/${tab}`)}
        onEditor={(write) => {
          live.write = songWrite(song.id, write)
        }}
        extensions={[highlight.current, runOutOfHistory(live), examplePattern]}
      />
      </div>
      {view && <div id={CANVAS_VIEW_ID} data-testid="canvas-view" className="cm-canvas-view">{view}</div>}
      {error && (
        <p role="alert" data-testid="editor-error" style={{ fontFamily: MONO }} className="text-sm text-[var(--cm-error)]">
          {error}
        </p>
      )}
    </section>
  )
}
