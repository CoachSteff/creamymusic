import type { SamplesState } from '../transport/transport.ts'
import { modKey } from './shortcuts.ts'

// The transport status line (B-170, B-182). It is a polite live region, so its text changes only with the
// states a listener needs: playing or stopped, and the samples loading, just loaded or failed.

/** True when the samples have just arrived after the page showed them loading; not when they were ready at once. */
export function samplesJustLoaded(shown: SamplesState, next: SamplesState): boolean {
  return shown === 'loading' && next === 'ready'
}

/** `mod` is the modifier the hint names: Cmd on macOS, Ctrl elsewhere (B-212). */
export function statusText(playing: boolean, samples: SamplesState, justLoaded: boolean, mod: string = modKey()): string {
  return (playing ? 'Playing' : 'Stopped')
    + (samples === 'loading' ? ' · Loading samples, drums play as synths' : '')
    + (samples === 'failed' ? ' · Samples did not load, drums play as synths' : '')
    + (samples === 'ready' && justLoaded ? ' · Samples loaded' : '')
    + ` · ${mod}+Enter to play, ${mod}+. to stop`
}

/**
 * How the code on screen differs from what plays (B-212): the shown tab was edited since Play, or another tab is
 * playing (the shown one was switched to, or an agent run plays its own).
 */
export type Edited = 'edited' | 'other'

export function editedText(edited: Edited, mod: string = modKey()): string {
  return edited === 'edited' ? `Edited: ${mod}+Enter to hear it` : `Another tab is playing: ${mod}+Enter to play this one`
}
