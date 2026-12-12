// Second-order low-pass and high-pass filters from Robert Bristow-Johnson's "Cookbook formulae for audio
// EQ biquad filter coefficients" (the Audio EQ Cookbook, also used by the WebAudio BiquadFilterNode).
// Direct Form I, computed in double precision.

export type BiquadType = 'lowpass' | 'highpass';

export class Biquad {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;

  constructor(type: BiquadType, cutoff: number, q: number, sampleRate: number) {
    const f = Math.min(Math.max(cutoff, 1), sampleRate * 0.49);
    const w0 = (2 * Math.PI * f) / sampleRate;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(q, 1e-4));
    const a0 = 1 + alpha;
    const k = type === 'lowpass' ? (1 - cos) / 2 : (1 + cos) / 2;
    this.b0 = k / a0;
    this.b1 = (type === 'lowpass' ? 2 * k : -2 * k) / a0;
    this.b2 = k / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  next(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }
}
