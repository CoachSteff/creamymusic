// The arpeggiator panel (B-077): the controls of an arp node in the code, with the B-016 knobs and a mode
// selector. Each change writes exactly one operation to the tree through the shared LiveCode store
// (src/grid/live.ts), so the code shows `^arp(...)` with the new value at once. Code without an arp gets a
// button that puts the whole pattern under one. Until the canvas view switcher (B-076) exists, this is a tool
// panel with layout key `arp`.

import { addArp, ARP_MODES, arpsOf, parseRational, type ArpMode, type ArpNode, type Operation } from '@creamymusic/core'
import { printMini } from '@creamymusic/mini'
import { useId, useMemo, useState, useSyncExternalStore } from 'react'
import { Knob } from '../controls/Knob.tsx'
import type { LiveCode } from '../grid/live.ts'
import './arp.css'
import { RATES, rateAt, ratePosition } from './rate.ts'

const GATE_STEPS = 20 // the gate knob moves in twentieths: 5% to 100%

const modeLabels: Record<ArpMode, string> = {
  up: 'Up',
  down: 'Down',
  'up-down': 'Up and down',
  'down-up': 'Down and up',
  'as-played': 'As played',
  random: 'Random',
}

export function ArpPanel({ live }: { live: LiveCode }) {
  const snap = useSyncExternalStore(live.subscribe, live.snapshot)
  const modeId = useId()
  const emptyId = useId()
  const [which, setWhich] = useState(0)
  const view = useMemo(() => {
    if (!snap.evaluation.ok) return { ok: false as const, reason: 'The code has an error; fix it to edit the arpeggiator.' }
    try {
      printMini(snap.evaluation.node)
    } catch {
      return { ok: false as const, reason: 'The code holds something the panel cannot write back yet, such as rev or every.' }
    }
    return { ok: true as const, arps: arpsOf(snap.evaluation.node) }
  }, [snap])

  if (!view.ok) {
    return (
      <p data-testid="arp-readonly" className="cm-grid-readonly">
        <span className="cm-section-label">Read only</span> {view.reason}
      </p>
    )
  }

  const edit = (op: Operation) => live.edit(op, 'arp')

  if (view.arps.length === 0) {
    // B-218: the button first, in plain words; the code for it is only the second way in.
    return (
      <div className="cm-arp-empty" data-testid="arp-empty">
        <button
          type="button"
          className="cm-button btn btn--quiet btn--sm"
          aria-describedby={emptyId}
          onClick={() => {
            const { evaluation } = live.snapshot()
            if (evaluation.ok) edit(addArp(evaluation.node))
          }}
        >
          Add an arpeggiator
        </button>
        <p id={emptyId} className="cm-soft">
          An arpeggiator plays the notes of a chord one after another. The button puts the whole pattern under one.
        </p>
        <p className="cm-soft">
          Or write one in the code, such as <code>[c,e,g]^arp(up,2,8,1/2)</code>.
        </p>
      </div>
    )
  }

  const index = Math.min(which, view.arps.length - 1)
  const arp: ArpNode = view.arps[index]
  /** One set-param operation, only when the value really changes (a knob drag reports many equal values). */
  const set = (op: Operation & { op: 'set-param' }) => {
    if ((arp as Record<string, unknown>)[op.param] === op.value) return
    edit(op)
  }
  const ratePos = ratePosition(arp.rate)
  const gate = parseRational(arp.gate).toNumber()

  return (
    <div className="cm-arp" data-testid="arp-panel">
      {view.arps.length > 1 && (
        <label className="cm-arp-field">
          <span className="cm-control-label">Arpeggiator</span>
          <select className="cm-select select" value={index} onChange={(e) => setWhich(Number(e.target.value))}>
            {view.arps.map((a, i) => (
              <option key={a.id} value={i}>
                {i + 1} of {view.arps.length}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="cm-arp-field">
        <label className="cm-control-label" htmlFor={modeId}>
          Mode
        </label>
        <select
          id={modeId}
          className="cm-select select"
          value={arp.mode}
          onChange={(e) => set({ op: 'set-param', id: arp.id, param: 'mode', value: e.target.value as ArpMode })}
        >
          {ARP_MODES.map((m) => (
            <option key={m} value={m}>
              {modeLabels[m]}
            </option>
          ))}
        </select>
      </div>
      <Knob
        dense
        label="Octaves"
        min={1}
        max={4}
        step={1}
        defaultValue={1}
        value={arp.octaves}
        format={(v) => `${Math.round(v)} ${Math.round(v) === 1 ? 'octave' : 'octaves'}`}
        onChange={(v) => set({ op: 'set-param', id: arp.id, param: 'octaves', value: Math.round(v) })}
      />
      <Knob
        dense
        label="Rate"
        min={0}
        max={RATES.length - 1}
        step={1}
        defaultValue={RATES.indexOf('8')}
        value={ratePos}
        format={(v) => `${v === ratePos ? arp.rate : RATES[Math.round(v)]} per cycle`}
        onChange={(v) => {
          const rate = rateAt(arp.rate, v)
          if (rate !== null) set({ op: 'set-param', id: arp.id, param: 'rate', value: rate })
        }}
      />
      <Knob
        dense
        label="Gate"
        min={1 / GATE_STEPS}
        max={1}
        step={1 / GATE_STEPS}
        defaultValue={0.5}
        value={gate}
        format={(v) => `${Math.round(v * 100)}%`}
        onChange={(v) => {
          const k = Math.min(GATE_STEPS, Math.max(1, Math.round(v * GATE_STEPS)))
          set({ op: 'set-param', id: arp.id, param: 'gate', value: parseRational(`${k}/${GATE_STEPS}`).toString() })
        }}
      />
      {arp.mode === 'random' && (
        <Knob
          dense
          label="Seed"
          min={0}
          max={99}
          step={1}
          value={Math.min(99, arp.seed)}
          format={(v) => `${Math.round(v)}`}
          onChange={(v) => set({ op: 'set-param', id: arp.id, param: 'seed', value: Math.round(v) })}
        />
      )}
    </div>
  )
}
