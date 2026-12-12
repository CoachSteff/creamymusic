import { useState, type ReactNode } from 'react'
import { createPlatform, type Platform } from '@creamymusic/platform'
import { Capabilities } from './Capabilities.tsx'
import { MidiOutputs } from './MidiOutputs.tsx'
import { LivePanel } from './editor/LivePanel.tsx'
import { Studio } from './layout/Studio.tsx'
import { LiveCode } from './grid/live.ts'
import { StepGrid } from './grid/StepGrid.tsx'
import { PianoRoll } from './roll/PianoRoll.tsx'
import { ArpPanel } from './arp/ArpPanel.tsx'

export const title = 'Creamymusic'

// `editor` fills the Code panel; it defaults to the live code editor (B-008). The step grid (B-022), the piano
// roll (B-023) and the arpeggiator (B-077) edit the same code through `live`.
export function App({ platform = defaultPlatform(), editor }: { platform?: Platform; editor?: ReactNode }) {
  const [live] = useState(() => new LiveCode())
  return (
    <Studio
      title={title}
      editor={editor ?? <LivePanel live={live} />}
      tools={{ grid: <StepGrid live={live} />, pianoRoll: <PianoRoll live={live} />, arp: <ArpPanel live={live} /> }}
      chat={
        <>
          <p className="cm-soft">The agent chat is not built yet.</p>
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
