import type { ReactNode } from 'react'
import { createWebPlatform, type Platform } from '@creamymusic/platform'
import { Capabilities } from './Capabilities.tsx'
import { Studio } from './layout/Studio.tsx'

export const title = 'Creamymusic'

// `editor` is the slot for the code editor (B-008): mount it here, e.g. `editor={<CodeEditor />}`.
export function App({ platform = defaultPlatform(), editor }: { platform?: Platform; editor?: ReactNode }) {
  return (
    <Studio
      title={title}
      editor={editor}
      chat={
        <>
          <p className="cm-soft">The agent chat is not built yet.</p>
          <Capabilities platform={platform} />
        </>
      }
    />
  )
}

let cached: Platform | undefined
function defaultPlatform() {
  return (cached ??= createWebPlatform())
}
