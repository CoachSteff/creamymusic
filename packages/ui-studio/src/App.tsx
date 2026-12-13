import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { EditorState } from '@codemirror/state'
import { createPlatform, type Platform } from '@creamymusic/platform'
import { Capabilities } from './Capabilities.tsx'
import { MidiOutputs } from './MidiOutputs.tsx'
import { INITIAL, LivePanel } from './editor/LivePanel.tsx'
import { Studio } from './layout/Studio.tsx'
import { LiveCode } from './grid/live.ts'
import { StepGrid } from './grid/StepGrid.tsx'
import { views } from './views/registry.tsx'
import { resolveView, shownViews } from './views/views.ts'
import { PianoRoll } from './roll/PianoRoll.tsx'
import { ArpPanel } from './arp/ArpPanel.tsx'
import { KeysPanel } from './keys/KeysPanel.tsx'
import { MixerPanel } from './mixer/MixerPanel.tsx'
import { LibraryColumn } from './library/LibraryColumn.tsx'
import { SongCreate, SongLists } from './library/SongNav.tsx'
import { cpsToBpm } from '@creamymusic/core'
import type { StudioStatus } from './layout/Studio.tsx'
import { activeSong, findSong, loadLibrary, saveLibrary, updateSong, type Library } from './library/model.ts'
import { plainStart, starterLibrary } from './library/starter.ts'
import { ClosedTabs, type TabsState } from './tabs/model.ts'
import type { ClosedTab } from './tabs/EditorTabs.tsx'

export const title = 'Creamymusic'

function storage(): Storage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

// `editor` fills the Code panel; it defaults to the live code editor (B-008). The step grid (B-022), the piano
// roll (B-023) and the arpeggiator (B-077) edit the same code through `live`; the keyboard (B-078) plays through it, and the mixer (B-033) edits and meters its tracks. The library (B-075) holds the songs;
// the editor shows the open one. The canvas shows one view of the open song (B-076), chosen per song.
// No agent chat yet, so no Agent column (B-210); what this browser can do and its MIDI outputs are in About.
export function App({ platform = defaultPlatform(), editor }: { platform?: Platform; editor?: ReactNode }) {
  const [live] = useState(() => new LiveCode())
  const [loaded] = useState<Library>(() => loadLibrary(storage(), INITIAL, plainStart() ? undefined : starterLibrary))
  const [lib, setLib] = useState(loaded)
  // Nothing is written until something changes, so opening the studio never overwrites what is stored.
  // A layout effect: a tab change reported from the editor's layout effect is stored before the task ends.
  useLayoutEffect(() => {
    if (lib !== loaded) saveLibrary(storage(), lib)
  }, [lib, loaded])

  // The studio has made its first commit and run its mount effects: e2e tests wait for this before touching the
  // debug hook (B-116). A passive effect, not a layout one: the code editor and the hook's test extras (agentEdit,
  // gridOps, runAgent) are set up in children's passive effects, and those run before their parent's.
  useEffect(() => {
    if (window.__creamDebug) window.__creamDebug.mounted = true
  }, [])

  // Every song's EditorStates by tab id, for as long as the page is open, so undo survives switching songs.
  const states = useRef(new Map<string, Map<string, EditorState>>())
  const song = activeSong(lib)
  let songStates = states.current.get(song.id)
  if (!songStates) states.current.set(song.id, (songStates = new Map()))
  // Every song's closed tabs, so Ctrl/Cmd+Shift+T reopens the open song's last closed tab (B-112).
  const closed = useRef(new ClosedTabs<ClosedTab>())

  // Another song opens: an agent run in the open song stops, and its edits are written while its editor is still
  // there (B-139).
  const onLibrary = (next: Library) => {
    if (activeSong(next).id !== song.id) live.closeSong(song.id)
    setLib(next)
  }
  const onTabs = useCallback((id: string, tabs: TabsState) => setLib((l) => updateSong(l, id, (s) => ({ ...s, tabs }))), [])
  const onCps = useCallback((id: string, cps: number) => setLib((l) => updateSong(l, id, (s) => ({ ...s, cps }))), [])
  const onView = useCallback(
    (id: string) => setLib((l) => ((activeSong(l).view ?? 'code') === id ? l : updateSong(l, l.active, (s) => ({ ...s, view: id })))),
    [],
  )
  // Any song's tab, for an arrangement's clips (B-035); read from the latest library at the time of asking.
  const libNow = useRef(lib)
  libNow.current = lib
  const lookup = useCallback((songId: string, tabId: string) => {
    const s = findSong(libNow.current, songId)
    const tab = s?.tabs.tabs.find((t) => t.id === tabId)
    return s && tab ? { code: tab.code, name: tab.name, songName: s.name } : undefined
  }, [])
  const view = resolveView(views, song.view)
  const View = view.component
  const [status, setStatus] = useState<StudioStatus>({ playing: false, samples: 'idle' })
  const parts = song.tabs.tabs.length
  const subtitle = `${Math.round(cpsToBpm(song.cps) * 10) / 10} BPM · ${parts} ${parts === 1 ? 'part' : 'parts'}`

  return (
    <Studio
      title={title}
      song={{ id: song.id, name: song.name, subtitle }}
      status={status}
      songs={{ create: <SongCreate lib={lib} onChange={onLibrary} />, lists: <SongLists lib={lib} onChange={onLibrary} /> }}
      library={<LibraryColumn lib={lib} onChange={onLibrary} />}
      canvas={{ views: shownViews(views), active: view.id, onSelect: onView }}
      editor={
        editor ?? (
          <LivePanel live={live} song={song} states={songStates} closed={closed.current} onTabs={onTabs} onCps={onCps} view={View && <View live={live} />} midi={platform.midi} lookup={lookup} onStatus={setStatus} />
        )
      }
      tools={{ grid: <StepGrid live={live} />, pianoRoll: <PianoRoll live={live} />, arp: <ArpPanel live={live} />, keys: <KeysPanel live={live} platform={platform} />, mixer: <MixerPanel live={live} /> }}
      about={
        <>
          <Capabilities platform={platform} />
          <MidiOutputs platform={platform} />
        </>
      }
    />
  )
}

let cached: Platform | undefined
function defaultPlatform() {
  return (cached ??= createPlatform())
}
