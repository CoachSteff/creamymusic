import { useMemo, useState } from 'react'
import { Fader } from '../controls/Fader.tsx'
import { Knob } from '../controls/Knob.tsx'
import { Meter } from '../controls/Meter.tsx'
import { testSignal } from '../controls/testSignal.ts'

const formatPan = (v: number) => (Math.abs(v) < 0.5 ? 'Centre' : `${Math.round(Math.abs(v))}% ${v < 0 ? 'left' : 'right'}`)

export function ControlsSection({ still = false }: { still?: boolean }) {
  return (
    <div className="flex flex-col gap-4" data-testid="controls">
      <h2 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cm-fg-soft)' }}>
        Controls
      </h2>
      <div className="flex flex-wrap gap-4">
        <Strip title="Comfort" still={still} />
        <Strip title="Dense" dense still={still} />
      </div>
    </div>
  )
}

function Strip({ title, dense = false, still }: { title: string; dense?: boolean; still: boolean }) {
  const [gain, setGain] = useState(-6)
  const [pan, setPan] = useState(0)
  const [level, setLevel] = useState(-6)
  // Each strip gets its own test signal, a little out of phase, so the meters do not move in lockstep.
  const left = useMemo(() => testSignal(dense ? 1300 : 0), [dense])
  const right = useMemo(() => testSignal(dense ? 1550 : 250), [dense])
  return (
    <div
      role="group"
      aria-label={`${title} density`}
      data-testid={`strip-${title.toLowerCase()}`}
      className={`flex flex-col ${dense ? 'gap-1 p-2' : 'gap-3 p-4'}`}
      style={{ background: 'var(--cm-surface)', border: '1px solid var(--cm-border)', borderRadius: 16 }}
    >
      <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cm-fg-soft)' }}>
        {title}
      </h3>
      <div className={`flex items-end ${dense ? 'gap-2' : 'gap-6'}`}>
        <div className={`flex flex-col ${dense ? 'gap-2' : 'gap-4'}`}>
          <Knob label="Gain" value={gain} onChange={setGain} min={-24} max={24} step={1} defaultValue={0} dense={dense} />
          <Knob label="Pan" value={pan} onChange={setPan} min={-100} max={100} step={5} defaultValue={0} format={formatPan} dense={dense} />
        </div>
        <Fader label="Level" value={level} onChange={setLevel} defaultValue={0} dense={dense} />
        <Meter label="L" source={left} dense={dense} stillAt={still ? 2010 : undefined} />
        <Meter label="R" source={right} dense={dense} stillAt={still ? 2010 : undefined} />
      </div>
    </div>
  )
}
