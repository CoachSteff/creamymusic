// Band-limited oscillators by additive synthesis: each waveform is its Fourier series, summed only over the
// harmonics below Nyquist, so there is no aliasing by construction. sin(kθ) and cos(kθ) come from the
// Chebyshev recurrence x(k+1) = 2·cos θ·x(k) − x(k−1), which costs two multiply-adds per harmonic.
// Phase runs in [0, 1) and advances by dt = f / sampleRate each sample.
//
// We first tried 2-point PolyBLEP (Välimäki and Huovilainen, 2007). It leaves aliasing only about 23 dB
// below the fundamental for a 5 kHz saw at 44.1 kHz, short of the 40 dB the engine requires.

export const TWO_PI = 2 * Math.PI;

/** Number of harmonics strictly below Nyquist for a phase step dt. */
export function harmonics(dt: number): number {
  return Math.max(1, Math.ceil(0.5 / dt) - 1);
}

/** Rising saw, −1 at phase 0 to +1 just before 1: −(2/π) Σ sin(2πkp)/k. */
export function saw(phase: number, dt: number): number {
  const n = harmonics(dt);
  const th = TWO_PI * phase;
  const c2 = 2 * Math.cos(th);
  let prev = 0;
  let cur = Math.sin(th);
  let sum = 0;
  for (let k = 1; k <= n; k++) {
    sum += cur / k;
    const next = c2 * cur - prev;
    prev = cur;
    cur = next;
  }
  return (-2 / Math.PI) * sum;
}

/** Square, +1 for the first half of the cycle: (4/π) Σ over odd k of sin(2πkp)/k. */
export function square(phase: number, dt: number): number {
  const n = harmonics(dt);
  const th = TWO_PI * phase;
  const c2 = 2 * Math.cos(th);
  let prev = 0;
  let cur = Math.sin(th);
  let sum = 0;
  for (let k = 1; k <= n; k++) {
    if (k & 1) sum += cur / k;
    const next = c2 * cur - prev;
    prev = cur;
    cur = next;
  }
  return (4 / Math.PI) * sum;
}

/** Triangle, −1 at phase 0 and +1 at phase 0.5: −(8/π²) Σ over odd k of cos(2πkp)/k². */
export function triangle(phase: number, dt: number): number {
  const n = harmonics(dt);
  const th = TWO_PI * phase;
  const c = Math.cos(th);
  const c2 = 2 * c;
  let prev = 1;
  let cur = c;
  let sum = 0;
  for (let k = 1; k <= n; k++) {
    if (k & 1) sum += cur / (k * k);
    const next = c2 * cur - prev;
    prev = cur;
    cur = next;
  }
  return (-8 / (Math.PI * Math.PI)) * sum;
}
