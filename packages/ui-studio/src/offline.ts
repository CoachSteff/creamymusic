// Registers the studio's service worker (public/sw.js, B-013) on http(s) pages, then, once the sample bank
// is fetched, hands it every URL the page loaded before it took control, so a reload works offline after the
// very first visit.
// The desktop app (app://) serves its files from disk and needs none of this.

import { samplesFetched } from './transport/samples.ts'

export type OfflineState = 'pending' | 'ready' | 'unsupported' | 'failed'

declare global {
  interface Window {
    __creamOffline?: { state: OfflineState; failed: string[] }
  }
}

export function registerOffline() {
  const status = (window.__creamOffline = { state: 'pending' as OfflineState, failed: [] as string[] })
  if (!/^https?:$/.test(location.protocol) || !('serviceWorker' in navigator)) {
    status.state = 'unsupported'
    return
  }
  void (async () => {
    try {
      await navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { scope: './' })
      const reg = await navigator.serviceWorker.ready
      // On a first visit the page puts the sample files it fetched into the worker's cache (B-086); wait for
      // that, so the worker finds them there instead of downloading them again.
      await samplesFetched
      const urls = [location.href, ...performance.getEntriesByType('resource').map((e) => e.name)]
      navigator.serviceWorker.addEventListener('message', (m: MessageEvent<{ type: string; failed: string[] }>) => {
        if (m.data?.type !== 'cached') return
        status.failed = m.data.failed
        status.state = m.data.failed.length ? 'failed' : 'ready'
      })
      reg.active!.postMessage({ type: 'cache', urls })
    } catch (e) {
      console.warn('Creamymusic: offline support is off', e)
      status.state = 'failed'
    }
  })()
}
