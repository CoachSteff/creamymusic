// The on-screen keyboard (B-078): two octaves and a C that play the chosen instrument by pointer or touch, by the
// computer keyboard's A row (only while the panel has the focus, so typing code never sounds a note) and by MIDI
// input where the platform has Web MIDI, following inputs plugged in or removed after Connect (B-122; with no Refresh
// button since B-138). Notes the playing pattern sounds light up, following the audible time
// (B-019). Live notes go to the transport through `live.keys`, beside the scheduler. It is a tool panel with
// layout key `keys` and a canvas view (B-076) with the same id. The 25 keys are one Tab stop with a roving tabindex
// (B-123, the WAI-ARIA APG pattern): Tab lands on the last focused key, or middle C, the arrows move by a
// semitone, Home and End go to the ends, and Space or Enter plays the focused key while held. MIDI input plays at
// its velocity, and its sustain pedal (CC64) holds the notes let go of under it (B-125). Shift, or the Sustain button
// held by a pointer, does the same for the on-screen and computer keys (B-160): it latches while held, not as a toggle.

import { createPlatform, type Capability, type MidiConnection, type MidiPortInfo, type Platform } from '@creamymusic/platform'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { rootLabel, type SampleEntry } from '@creamymusic/audio-engine/sample-list'
import type { LiveCode, LiveKeys } from '../grid/live.ts'
import type { NoteSource } from '../transport/transport.ts'
import { SYNTHS } from '../transport/voices.ts'
import {
  clampOctave,
  COMPUTER_KEYS,
  DEFAULT_OCTAVE,
  KEY_COUNT,
  keyLabel,
  localPedal,
  lowestNote,
  MAX_OCTAVE,
  MIN_OCTAVE,
  OCTAVE_DOWN,
  OCTAVE_UP,
  parseMidi,
  pianoKeys,
  SUSTAIN,
  SUSTAIN_KEYS,
  Sustain,
} from './keyboard.ts'
import { confirmReload, midiFailure, RestartMidi } from '../midi-restart.tsx'
import './keys.css'
import { soundLabel, synthLabel } from './labels.ts'

type Midi =
  | { state: 'checking' }
  | { state: 'unavailable' }
  | { state: 'ready'; capability: Capability }
  | { state: 'connected'; inputs: string[] }
  | { state: 'error'; message: string; restart: boolean }

let cached: Platform | undefined
/** As a canvas view (B-076) the panel gets only `live`, so it makes the platform itself. */
const defaultPlatform = () => (cached ??= createPlatform())

/** The tooltip of a sound recorded at a root other than C4 (B-163); none for the rest. */
const rootTitle = (s: SampleEntry | undefined) =>
  s?.root ? `${s.name} is recorded at ${rootLabel(s.root)}, so a key plays it transposed from there (C4 = 60, middle C)` : undefined

export function KeysPanel({
  live,
  platform = defaultPlatform(),
  reload = confirmReload,
}: {
  live: LiveCode
  platform?: Platform
  reload?: () => void
}) {
  const instrumentId = useId()
  const helpId = useId()
  const root = useRef<HTMLDivElement>(null)
  const [octave, setOctave] = useState(DEFAULT_OCTAVE)
  const [instrument, setInstrument] = useState<string>('triangle')
  const [samples, setSamples] = useState<SampleEntry[]>([])
  const [midi, setMidi] = useState<Midi>({ state: 'checking' })
  // The roving key, by position: the buttons are keyed by position too, so the focused one survives an octave
  // shift. Position 12 is middle C at the default octave.
  const [roving, setRoving] = useState(12)

  // The notes held now, by who holds them; a ref so every handler sees the latest, a counter to re-render.
  const held = useRef(new Map<string, number>())
  const [, setVersion] = useState(0)
  const current = useRef({ octave, instrument })
  current.current = { octave, instrument }

  // MIDI notes let go of under the sustain pedal (B-125): sounding, but no longer held, so not shown pressed.
  const sustain = useRef(new Sustain())
  const press = (id: string, note: number, source: NoteSource, velocity = 1) => {
    sustain.current.press(id)
    held.current.set(id, note)
    live.keys?.noteOn(id, note, current.current.instrument, source, velocity)
    setVersion((v) => v + 1)
  }
  const release = (id: string) => {
    if (!held.current.delete(id)) return
    if (!sustain.current.hold(id)) live.keys?.noteOff(id)
    setVersion((v) => v + 1)
  }
  const pedal = (prefix: string, down: boolean) => {
    for (const id of sustain.current.pedal(prefix, down)) live.keys?.noteOff(id)
  }
  const releaseAll = (prefix: string) => {
    for (const id of [...held.current.keys()]) if (id.startsWith(prefix)) release(id)
  }
  // The sustain key for the on-screen and computer keys (B-160) is down while anything holds it: either Shift key,
  // or a pointer on the Sustain button.
  const sustainHolders = useRef(new Set<string>())
  const holdSustain = (holder: string, down: boolean) => {
    const was = sustainHolders.current.size > 0
    if (down) sustainHolders.current.add(holder)
    else sustainHolders.current.delete(holder)
    const is = sustainHolders.current.size > 0
    if (was === is) return
    for (const id of localPedal(sustain.current, is)) live.keys?.noteOff(id)
    setVersion((v) => v + 1)
  }
  const liftSustain = () => {
    for (const holder of [...sustainHolders.current]) holdSustain(holder, false)
  }

  // Stop lets go of every held note (B-121); a pointer still down then plays again only on its next press, not on
  // dragging into another key. Computer keys repeat with e.repeat set and MIDI sends nothing until its note-off,
  // so neither restarts while held.
  const stopped = useRef(new Set<number>())
  const dropAll = () => {
    sustain.current.clear()
    if (held.current.size === 0) return
    for (const id of held.current.keys()) if (id.startsWith('pointer:')) stopped.current.add(Number(id.slice(8)))
    held.current.clear()
    setVersion((v) => v + 1)
  }
  const onStop = useRef(dropAll)
  onStop.current = dropAll
  // The pointer lets go anywhere, on the keys or off them, or presses anew anywhere: from then on it plays again.
  useEffect(() => {
    const free = (e: globalThis.PointerEvent) => void stopped.current.delete(e.pointerId)
    const events = ['pointerdown', 'pointerup', 'pointercancel'] as const
    for (const type of events) window.addEventListener(type, free, true)
    return () => {
      for (const type of events) window.removeEventListener(type, free, true)
    }
  }, [])

  // Everything held is released when the panel closes.
  useEffect(() => () => {
    for (const id of [...held.current.keys(), ...sustain.current.sustained]) live.keys?.noteOff(id)
    held.current.clear()
    localPedal(sustain.current, false)
    sustain.current.clear()
    sustainHolders.current.clear()
  }, [live])

  // The sample bank's sounds join the instrument list once it has loaded. The live panel lends `live.keys`
  // in its own effect, so this waits a frame for it if needed.
  useEffect(() => {
    let cancelled = false
    let frame = 0
    const load = () => {
      if (cancelled) return
      if (!live.keys) {
        frame = requestAnimationFrame(load)
        return
      }
      live.keys.listSamples().then((list) => !cancelled && setSamples(list), () => {})
    }
    load()
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [live])

  // The pattern's sounding notes, read every frame and written straight onto the keys, so a key lights in the
  // frame its note is heard rather than one React commit later.
  const bed = useRef<HTMLDivElement>(null)
  const bedKeys = () => bed.current?.querySelectorAll<HTMLButtonElement>('.cm-key') ?? []
  useEffect(() => {
    let frame = 0
    // The live panel lends `live.keys` in its own effect, so the Stop subscription follows it frame by frame.
    let keys: LiveKeys | undefined
    let unsubscribe: (() => void) | undefined
    const tick = () => {
      if (live.keys !== keys) {
        unsubscribe?.()
        keys = live.keys
        unsubscribe = keys?.onStop(() => onStop.current())
      }
      const lit = new Set(live.keys?.soundingNotes() ?? [])
      for (const el of bed.current?.querySelectorAll<HTMLElement>('[data-note]') ?? []) {
        const on = lit.has(Number(el.dataset.note))
        if (on !== el.hasAttribute('data-sounding')) el.toggleAttribute('data-sounding', on)
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => {
      cancelAnimationFrame(frame)
      unsubscribe?.()
    }
  }, [live])

  useEffect(() => {
    let cancelled = false
    platform.midi.capability().then(
      (capability) => !cancelled && setMidi(capability.status === 'unavailable' ? { state: 'unavailable' } : { state: 'ready', capability }),
      () => !cancelled && setMidi({ state: 'unavailable' }),
    )
    return () => void (cancelled = true)
  }, [platform])

  // MIDI inputs: every input the platform sees plays the keyboard, including one plugged in after Connect. An input
  // that goes away stops listening and lets go of the notes it held (B-122).
  const stopMidi = useRef<(() => void)[]>([])
  const listening = useRef(new Map<string, () => void>())
  // Connected, the input list follows itself and the Connect button goes (B-138), so the focus moves to the status.
  const midiStatus = useRef<HTMLParagraphElement>(null)
  const focusStatus = useRef(false)
  useEffect(() => {
    if (midi.state === 'connected' && focusStatus.current) {
      focusStatus.current = false
      midiStatus.current?.focus()
    }
  }, [midi])
  const stopAllMidi = () => {
    stopMidi.current.forEach((f) => f())
    stopMidi.current = []
    listening.current.forEach((f) => f())
    listening.current.clear()
  }
  useEffect(() => stopAllMidi, [])
  // A failed start says so and offers Restart MIDI, as the MIDI outputs do (B-167, midi-restart.tsx).
  const connectMidi = async (restart = false) => {
    stopAllMidi()
    for (const id of sustain.current.lift('midi:')) live.keys?.noteOff(id)
    releaseAll('midi:')
    let connection: MidiConnection
    try {
      connection = await platform.midi.connect()
    } catch (e) {
      setMidi({ state: 'error', ...midiFailure(e, restart, reload) })
      return
    }
    const follow = (inputs: MidiPortInfo[]) => {
      const ids = new Set(inputs.map((i) => i.id))
      for (const [id, stop] of listening.current) {
        if (ids.has(id)) continue
        stop()
        listening.current.delete(id)
        for (const note of sustain.current.lift(`midi:${id}:`)) live.keys?.noteOff(note)
        releaseAll(`midi:${id}:`)
      }
      for (const input of inputs) {
        if (listening.current.has(input.id)) continue
        listening.current.set(
          input.id,
          connection.onMessage(input.id, (data) => {
            const m = parseMidi(data)
            if (!m) return
            const channel = `midi:${input.id}:${m.channel}:`
            if (m.type === 'cc') {
              if (m.controller === SUSTAIN) pedal(channel, m.value >= 64)
              return
            }
            const id = `${channel}${m.note}`
            if (m.type === 'on') press(id, m.note, 'midi', m.velocity / 127)
            else release(id)
          }),
        )
      }
      setMidi({ state: 'connected', inputs: inputs.map((i) => i.name || i.id) })
    }
    focusStatus.current = true
    follow(connection.inputs())
    stopMidi.current.push(connection.onInputsChange(follow))
  }

  // A key held by Space or Enter is held by that physical key, not by the button under focus, whose note an octave
  // shift changes; a shift lets it go.
  const buttonHold = (key: string) => `button:${key === ' ' ? 'Space' : 'Enter'}`
  const shift = (by: number) => {
    releaseAll('button:')
    setOctave((o) => clampOctave(o + by))
  }

  // A keyup lost to another window would leave a note sounding, so leaving the window lets go of the keys and the
  // sustain key. Shift is let go of wherever the focus has gone since it went down, so its keyup is heard anywhere.
  useEffect(() => {
    const leave = () => {
      releaseAll('key:')
      releaseAll('button:')
      liftSustain()
    }
    const up = (e: globalThis.KeyboardEvent) => {
      if (SUSTAIN_KEYS.includes(e.code)) holdSustain(e.code, false)
    }
    window.addEventListener('blur', leave)
    window.addEventListener('keyup', up, true)
    return () => {
      window.removeEventListener('blur', leave)
      window.removeEventListener('keyup', up, true)
    }
  })

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const target = e.target as HTMLElement
    if (target.closest('select, input, textarea')) return
    // Shift is not prevented, so Shift+Tab still moves the focus.
    if (SUSTAIN_KEYS.includes(e.code)) return holdSustain(e.code, true)
    const keyNote = target.dataset.note
    if (keyNote !== undefined && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      const at = Number(target.dataset.index)
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? KEY_COUNT - 1 : Math.min(KEY_COUNT - 1, Math.max(0, at + (e.key === 'ArrowLeft' ? -1 : 1)))
      if (to === at) return
      setRoving(to)
      bedKeys()[to]?.focus()
      return
    }
    if (keyNote !== undefined && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault()
      if (!e.repeat && !held.current.has(buttonHold(e.key))) press(buttonHold(e.key), Number(keyNote), 'key')
      return
    }
    const offset = COMPUTER_KEYS[e.code]
    if (offset === undefined && e.code !== OCTAVE_DOWN && e.code !== OCTAVE_UP) return
    e.preventDefault()
    if (e.repeat) return
    if (e.code === OCTAVE_DOWN) shift(-1)
    else if (e.code === OCTAVE_UP) shift(1)
    else if (!held.current.has(`key:${e.code}`)) press(`key:${e.code}`, lowestNote(current.current.octave) + offset, 'key')
  }
  const onKeyUp = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') release(buttonHold(e.key))
    release(`key:${e.code}`)
  }

  const keyDown = (e: PointerEvent<HTMLButtonElement>, note: number) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // WebKit does not focus a button on click; the pressed key takes the focus, so it becomes the roving key.
    e.currentTarget.focus({ preventScroll: true })
    press(`pointer:${e.pointerId}`, note, 'pointer')
  }
  const keyEnter = (e: PointerEvent<HTMLButtonElement>, note: number) => {
    // A mouse dragged across the keys plays each one it enters (touch keeps its first key).
    if (e.pointerType === 'mouse' && e.buttons & 1 && !stopped.current.has(e.pointerId)) press(`pointer:${e.pointerId}`, note, 'pointer')
  }
  const keyUp = (e: PointerEvent<HTMLButtonElement>) => release(`pointer:${e.pointerId}`)

  const sustainDown = sustainHolders.current.size > 0
  const notesHeld = new Set(held.current.values())
  const keys = pianoKeys(octave)
  const range = `${keyLabel(keys[0].note)} to ${keyLabel(keys.at(-1)!.note)}`

  return (
    <div
      ref={root}
      className="cm-keys"
      data-testid="keys-panel"
      role="group"
      aria-label="Piano keyboard"
      aria-describedby={helpId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={(e) => {
        if (root.current?.contains(e.relatedTarget as Node | null)) return
        releaseAll('key:')
        releaseAll('button:')
      }}
      onPointerDown={() => {
        // WebKit does not focus a button on click, so the panel takes the focus for the computer keys.
        if (!root.current?.contains(document.activeElement)) root.current?.focus({ preventScroll: true })
      }}
    >
      <div className="cm-keys-bar">
        <div className="cm-keys-field">
          <label className="cm-control-label" htmlFor={instrumentId}>
            Instrument
          </label>
          <select
            id={instrumentId}
            className="cm-select select"
            value={instrument}
            title={rootTitle(samples.find((s) => s.name === instrument))}
            onChange={(e) => setInstrument(e.target.value)}
          >
            <optgroup label="Synths">
              {SYNTHS.map((s) => (
                <option key={s} value={s}>
                  {synthLabel(s)}
                </option>
              ))}
            </optgroup>
            {samples.length > 0 && (
              <optgroup label="Samples">
                {samples.map((s) => (
                  <option key={s.name} value={s.name} title={rootTitle(s)}>
                    {soundLabel(s.name)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </div>
        <div className="cm-keys-octave" role="group" aria-label="Octave">
          <button type="button" tabIndex={0} className="cm-button btn btn--quiet btn--sm" disabled={octave <= MIN_OCTAVE} onClick={() => shift(-1)}>
            Octave down
          </button>
          <span data-testid="keys-range" className="cm-keys-range" aria-live="polite">
            {range}
          </span>
          <button type="button" tabIndex={0} className="cm-button btn btn--quiet btn--sm" disabled={octave >= MAX_OCTAVE} onClick={() => shift(1)}>
            Octave up
          </button>
        </div>
        {/* Out of the Tab order: from the keyboard, Shift is the sustain key. */}
        <button
          type="button"
          tabIndex={-1}
          className="cm-toggle cm-keys-sustain"
          aria-pressed={sustainDown}
          title="Sustain: hold Shift, or hold this button, and the notes you let go of keep sounding until you let go"
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return
            // The button keeps the pointer until it lifts (B-232), so the bar moving under a still pointer, or the
            // pointer sliding off, does not lift the sustain: only letting go does, wherever that is.
            e.currentTarget.setPointerCapture(e.pointerId)
            holdSustain(`pointer:${e.pointerId}`, true)
          }}
          onPointerUp={(e) => holdSustain(`pointer:${e.pointerId}`, false)}
          onPointerCancel={(e) => holdSustain(`pointer:${e.pointerId}`, false)}
          onLostPointerCapture={(e) => holdSustain(`pointer:${e.pointerId}`, false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          Sustain
        </button>
        <p ref={midiStatus} tabIndex={-1} data-testid="keys-midi" className="cm-soft cm-keys-midi">
          {midi.state === 'checking' && 'Checking for MIDI…'}
          {midi.state === 'unavailable' && 'MIDI is unavailable in this browser; the keys and the computer keyboard still play.'}
          {midi.state === 'connected' &&
            (midi.inputs.length ? `MIDI input: ${midi.inputs.join(', ')}` : 'No MIDI inputs found.')}
          {midi.state === 'error' && <span role="alert">{midi.restart ? midi.message : `MIDI did not connect: ${midi.message}`}</span>}
          {midi.state === 'error' && midi.restart && (
            <>
              {' '}
              <RestartMidi className="cm-button btn btn--quiet btn--sm" onClick={() => void connectMidi(true)} />
            </>
          )}
          {(midi.state === 'ready' || (midi.state === 'error' && !midi.restart)) && (
            <>
              {' '}
              <button type="button" tabIndex={0} className="cm-button btn btn--quiet btn--sm" onClick={() => void connectMidi()}>
                Connect MIDI input
              </button>
            </>
          )}
        </p>
      </div>
      <p id={helpId} className="cm-soft cm-keys-help">
        With the keyboard focused, the A row plays: A W S E D F T G Y H U J K. Z and X shift the octave. On a key, the
        arrows move between keys and Space or Enter plays it. Hold Shift, or the Sustain button, to sustain: a note let go
        of keeps sounding until Shift is let go of.
      </p>
      <div ref={bed} className="cm-keys-bed" style={{ ['--cm-keys-whites' as string]: keys.filter((k) => !k.black).length }}>
        {keys.map((k, i) => (
          <button
            key={i}
            type="button"
            tabIndex={i === roving ? 0 : -1}
            className={`cm-key ${k.black ? 'cm-key-black' : 'cm-key-white'}`}
            style={{ ['--cm-key-i' as string]: k.white }}
            aria-label={k.label}
            aria-pressed={notesHeld.has(k.note)}
            data-note={k.note}
            data-index={i}
            onFocus={() => {
              // Focus moving to another key lets go of a key held by Space or Enter.
              releaseAll('button:')
              setRoving(i)
            }}
            onPointerDown={(e) => keyDown(e, k.note)}
            onPointerEnter={(e) => keyEnter(e, k.note)}
            onPointerUp={keyUp}
            onPointerLeave={keyUp}
            onPointerCancel={keyUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            {!k.black && k.note % 12 === 0 && <span aria-hidden="true">{k.label}</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
