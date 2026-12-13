import type { SamplesState } from '../transport/transport.ts'

// The transport status line (B-170, B-182). It is a polite live region, so its text changes only with the
// states a listener needs: playing or stopped, and the samples loading, just loaded or failed.

/** True when the samples have just arrived after the page showed them loading; not when they were ready at once. */
export function samplesJustLoaded(shown: SamplesState, next: SamplesState): boolean {
  return shown === 'loading' && next === 'ready'
}

export function statusText(playing: boolean, samples: SamplesState, justLoaded: boolean): string {
  return (playing ? 'Playing' : 'Stopped')
    + (samples === 'loading' ? ' · Loading samples, drums play as synths' : '')
    + (samples === 'failed' ? ' · Samples did not load, drums play as synths' : '')
    + (samples === 'ready' && justLoaded ? ' · Samples loaded' : '')
    + ' · Ctrl+Enter to play, Ctrl+. to stop'
}
