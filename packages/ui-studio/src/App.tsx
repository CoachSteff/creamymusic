import type { ReactNode } from 'react'
import { createPlatform, type Platform } from '@creamymusic/platform'
import { Capabilities } from './Capabilities.tsx'
import { MidiOutputs } from './MidiOutputs.tsx'
import { LivePanel } from './editor/LivePanel.tsx'
import { Studio } from './layout/Studio.tsx'

export const title = 'Creamymusic'

// `editor` fills the Code panel; it defaults to the live code editor (B-008).
export function App({ platform = defaultPlatform(), editor }: { platform?: Platform; editor?: ReactNode }) {
  return (
    <Studio
      title={title}
      editor={editor ?? <LivePanel />}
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
