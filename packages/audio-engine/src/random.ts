// Marsaglia's xorshift32 (Journal of Statistical Software, 2003): small, fast and the same in every JS engine.

export class Xorshift32 {
  private state: number;
  constructor(seed: number) {
    // A zero state would stay zero forever, so mix the seed and keep it non-zero.
    this.state = (Math.imul(seed | 0, 0x9e3779b1) ^ 0x6d2b79f5) >>> 0 || 1;
  }
  /** Uniform in [-1, 1). */
  next(): number {
    let x = this.state;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.state = x >>> 0;
    return this.state / 2 ** 31 - 1;
  }
}
