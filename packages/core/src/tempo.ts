// The tempo range the studio and the agent share. Tempo is in cycles per second (cps); the studio shows it as
// beats per minute at four beats per cycle, so BPM = cps × 240.

export const MIN_CPS = 0.05
export const MAX_CPS = 4
export const BEATS_PER_CYCLE = 4

export const cpsToBpm = (cps: number): number => cps * 60 * BEATS_PER_CYCLE
export const bpmToCps = (bpm: number): number => bpm / (60 * BEATS_PER_CYCLE)

/** True for a finite cps within MIN_CPS..MAX_CPS; so never zero, negative, NaN or infinite. */
export const isValidCps = (cps: unknown): cps is number =>
  typeof cps === 'number' && Number.isFinite(cps) && cps >= MIN_CPS && cps <= MAX_CPS
