// The two shared send buses: a stereo feedback delay and a Schroeder-Moorer reverb (parallel low-passed
// feedback combs into series allpasses: Schroeder 1962, Moorer 1979). Delay lengths are our own choice:
// primes between 25 and 38 ms for the combs, 5 to 12 ms for the allpasses, scaled to the sample rate.

export class StereoDelay {
  private readonly bufL: Float64Array;
  private readonly bufR: Float64Array;
  private write = 0;
  private delaySamples: number;
  private readonly sampleRate: number;
  feedback = 0.5;

  constructor(sampleRate: number, maxSeconds = 4) {
    const size = Math.ceil(maxSeconds * sampleRate) + 1;
    this.bufL = new Float64Array(size);
    this.bufR = new Float64Array(size);
    this.delaySamples = Math.round(0.25 * sampleRate);
    this.sampleRate = sampleRate;
  }

  setTime(seconds: number) {
    this.delaySamples = Math.min(this.bufL.length - 1, Math.max(1, Math.round(seconds * this.sampleRate)));
  }

  /** Adds the delayed signal for inputs (inL, inR) into out[0..1]. */
  next(inL: number, inR: number, out: [number, number]) {
    const size = this.bufL.length;
    let read = this.write - this.delaySamples;
    if (read < 0) read += size;
    const yL = this.bufL[read];
    const yR = this.bufR[read];
    const fb = Math.min(Math.max(this.feedback, 0), 0.98);
    this.bufL[this.write] = inL + yL * fb;
    this.bufR[this.write] = inR + yR * fb;
    if (++this.write === size) this.write = 0;
    out[0] = yL;
    out[1] = yR;
  }
}

class Comb {
  private readonly buf: Float64Array;
  private i = 0;
  private filtered = 0;
  constructor(length: number) { this.buf = new Float64Array(length); }
  next(x: number, feedback: number, damp: number): number {
    const y = this.buf[this.i];
    this.filtered = y * (1 - damp) + this.filtered * damp;
    this.buf[this.i] = x + this.filtered * feedback;
    if (++this.i === this.buf.length) this.i = 0;
    return y;
  }
}

class Allpass {
  private readonly buf: Float64Array;
  private i = 0;
  constructor(length: number) { this.buf = new Float64Array(length); }
  next(x: number): number {
    const g = 0.5;
    const delayed = this.buf[this.i];
    const v = x + g * delayed;
    this.buf[this.i] = v;
    if (++this.i === this.buf.length) this.i = 0;
    return delayed - g * v;
  }
}

const COMBS = [1103, 1171, 1259, 1327, 1409, 1483, 1567, 1663];
const ALLPASSES = [541, 431, 331, 223];
const SPREAD = 19;

export class Reverb {
  private readonly combsL: Comb[];
  private readonly combsR: Comb[];
  private readonly apsL: Allpass[];
  private readonly apsR: Allpass[];
  private feedback = 0.84;
  private readonly damp = 0.25;

  constructor(sampleRate: number) {
    const scale = (n: number) => Math.max(1, Math.round((n * sampleRate) / 44100));
    this.combsL = COMBS.map((n) => new Comb(scale(n)));
    this.combsR = COMBS.map((n) => new Comb(scale(n + SPREAD)));
    this.apsL = ALLPASSES.map((n) => new Allpass(scale(n)));
    this.apsR = ALLPASSES.map((n) => new Allpass(scale(n + SPREAD)));
  }

  /** Room size 0..1 maps to comb feedback 0.7..0.98, i.e. a longer tail. */
  setSize(size: number) {
    this.feedback = 0.7 + 0.28 * Math.min(Math.max(size, 0), 1);
  }

  next(inL: number, inR: number, out: [number, number]) {
    const x = (inL + inR) * 0.05;
    let l = 0;
    let r = 0;
    for (let k = 0; k < this.combsL.length; k++) {
      l += this.combsL[k].next(x, this.feedback, this.damp);
      r += this.combsR[k].next(x, this.feedback, this.damp);
    }
    for (let k = 0; k < this.apsL.length; k++) {
      l = this.apsL[k].next(l);
      r = this.apsR[k].next(r);
    }
    out[0] = l;
    out[1] = r;
  }
}
