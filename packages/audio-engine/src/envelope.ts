// A linear ADSR envelope. The gate opens at the voice's start and closes after `gate` samples; release
// then falls from wherever the level is to 0 over `release` seconds.

export class Adsr {
  private n = 0;
  private level = 0;
  private releaseFrom = 0;
  private releaseStep = 0;
  done = false;
  private readonly a: number;
  private readonly d: number;
  private readonly r: number;
  private readonly sustain: number;
  private gate: number;

  // Plain fields rather than constructor parameter properties, so Node can strip the types and run this file.
  constructor(attack: number, decay: number, sustain: number, release: number, gate: number, sampleRate: number) {
    this.sustain = sustain;
    this.gate = gate;
    this.a = Math.max(0, attack * sampleRate);
    this.d = Math.max(0, decay * sampleRate);
    this.r = Math.max(1, release * sampleRate);
  }

  /** Closes the gate now, if it is still open, so the release starts with the next sample (a live note-off). */
  close() {
    if (this.n < this.gate) this.gate = this.n;
  }

  next(): number {
    const n = this.n++;
    if (n < this.gate) {
      if (n < this.a) this.level = (n + 1) / this.a;
      else if (n < this.a + this.d) this.level = 1 - (1 - this.sustain) * ((n - this.a + 1) / this.d);
      else this.level = this.sustain;
      return this.level;
    }
    if (n === this.gate) {
      this.releaseFrom = this.level;
      this.releaseStep = this.level / this.r;
    }
    const value = this.releaseFrom - this.releaseStep * (n - this.gate + 1);
    if (value <= 0) {
      this.done = true;
      return 0;
    }
    return value;
  }
}
