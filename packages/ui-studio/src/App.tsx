import { createWebPlatform, type Platform } from '@creamymusic/platform'
import { Capabilities } from './Capabilities.tsx'
import { LivePanel } from './editor/LivePanel.tsx'

export const title = 'Creamymusic'

export function App({ platform = defaultPlatform() }: { platform?: Platform }) {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p>Placeholder studio. The engine is not built yet.</p>
      <LivePanel />
      <Capabilities platform={platform} />
    </main>
  )
}

let cached: Platform | undefined
function defaultPlatform() {
  return (cached ??= createWebPlatform())
}
