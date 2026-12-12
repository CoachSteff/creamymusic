// Key finding after Krumhansl and Schmuckler: correlate the duration-weighted pitch-class distribution with the
// 24 rotations of the major and minor key profiles and take the best match.
//
// Profiles: Krumhansl-Kessler probe-tone ratings, from C. L. Krumhansl, "Cognitive Foundations of Musical Pitch"
// (Oxford University Press, 1990), after Krumhansl & Kessler, Psychological Review 89 (1982), 334-368.
// Index 0 is the tonic.

export const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88] as const;
export const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17] as const;

/** Semitone steps above the tonic: the major scale and the natural minor scale. */
export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11] as const;
export const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10] as const;

export type Mode = 'major' | 'minor';

// Tonic names as they are usually spelled in each mode's key signature.
const MAJOR_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

export type Key = {
  /** Pitch class of the tonic, 0 = C ... 11 = B. */
  tonic: number;
  mode: Mode;
  /** For example "Eb major" or "C# minor". */
  name: string;
  /** Pitch classes of the key's scale (natural minor for minor keys), tonic first. */
  scale: number[];
  /** Pearson correlation of the best match, -1..1. */
  correlation: number;
  /** Correlation of the runner-up key, so a caller can see how clear the result is. */
  runnerUp: { name: string; correlation: number };
};

function pearson(x: readonly number[], y: readonly number[]): number {
  const n = x.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) { mx += x[i]; my += y[i]; }
  mx /= n;
  my /= n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = x[i] - mx;
    const dy = y[i] - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }
  return sxx === 0 || syy === 0 ? 0 : sxy / Math.sqrt(sxx * syy);
}

const keyName = (tonic: number, mode: Mode) => `${(mode === 'major' ? MAJOR_NAMES : MINOR_NAMES)[tonic]} ${mode}`;

/** The best-matching key for 12 pitch-class weights (C first), or null when every weight is zero. */
export function findKey(weights: readonly number[]): Key | null {
  if (weights.length !== 12) throw new RangeError(`need 12 pitch-class weights, got ${weights.length}`);
  if (!weights.some((w) => w > 0)) return null;
  const scores: { tonic: number; mode: Mode; correlation: number }[] = [];
  for (const mode of ['major', 'minor'] as const) {
    const profile = mode === 'major' ? MAJOR_PROFILE : MINOR_PROFILE;
    for (let tonic = 0; tonic < 12; tonic++) {
      // Rotate the profile so its tonic lands on `tonic`.
      const rotated = Array.from({ length: 12 }, (_, pc) => profile[(pc - tonic + 12) % 12]);
      scores.push({ tonic, mode, correlation: pearson(weights, rotated) });
    }
  }
  scores.sort((a, b) => b.correlation - a.correlation);
  const [best, second] = scores;
  const steps = best.mode === 'major' ? MAJOR_SCALE : MINOR_SCALE;
  return {
    tonic: best.tonic,
    mode: best.mode,
    name: keyName(best.tonic, best.mode),
    scale: steps.map((s) => (best.tonic + s) % 12),
    correlation: best.correlation,
    runnerUp: { name: keyName(second.tonic, second.mode), correlation: second.correlation },
  };
}
