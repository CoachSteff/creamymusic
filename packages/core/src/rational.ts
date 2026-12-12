// Exact rational numbers on BigInt. Always normalised: gcd(n, d) = 1 and d > 0.

function gcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  if (b < 0n) b = -b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

export class Rational {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new RangeError('Rational with zero denominator');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    const g = gcd(n, d) || 1n;
    this.n = n / g;
    this.d = d / g;
  }

  add(o: Rational): Rational { return new Rational(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o: Rational): Rational { return new Rational(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o: Rational): Rational { return new Rational(this.n * o.n, this.d * o.d); }
  div(o: Rational): Rational { return new Rational(this.n * o.d, this.d * o.n); }

  cmp(o: Rational): number {
    const l = this.n * o.d;
    const r = o.n * this.d;
    return l < r ? -1 : l > r ? 1 : 0;
  }
  eq(o: Rational): boolean { return this.n === o.n && this.d === o.d; }
  lt(o: Rational): boolean { return this.cmp(o) < 0; }
  lte(o: Rational): boolean { return this.cmp(o) <= 0; }
  gt(o: Rational): boolean { return this.cmp(o) > 0; }
  gte(o: Rational): boolean { return this.cmp(o) >= 0; }
  min(o: Rational): Rational { return this.lte(o) ? this : o; }
  max(o: Rational): Rational { return this.gte(o) ? this : o; }

  /** Largest integer <= this. */
  floor(): bigint {
    const q = this.n / this.d; // BigInt division truncates toward zero
    return this.n < 0n && q * this.d !== this.n ? q - 1n : q;
  }
  /** The start of the cycle that contains this time. */
  sam(): Rational { return new Rational(this.floor()); }

  /** Only for audio output. Event times themselves never leave Rational. */
  toNumber(): number { return Number(this.n) / Number(this.d); }
  toString(): string { return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`; }
  toJSON(): string { return this.toString(); }
}

export const r = (n: number | bigint, d: number | bigint = 1): Rational => {
  if (typeof n === 'number' && !Number.isInteger(n)) throw new TypeError(`r() needs integers, got ${n}`);
  if (typeof d === 'number' && !Number.isInteger(d)) throw new TypeError(`r() needs integers, got ${d}`);
  return new Rational(BigInt(n), BigInt(d));
};

/** Parse "3", "-2", "3/4" or a decimal such as "1.5" exactly, never through a float. */
export function parseRational(text: string): Rational {
  const s = text.trim();
  let m = /^(-?\d+)\/(\d+)$/.exec(s);
  if (m) return new Rational(BigInt(m[1]), BigInt(m[2]));
  m = /^(-?)(\d*)\.?(\d*)$/.exec(s);
  if (m && (m[2] || m[3])) {
    const digits = (m[2] || '0') + m[3];
    const n = BigInt(digits) * (m[1] ? -1n : 1n);
    return new Rational(n, 10n ** BigInt(m[3].length));
  }
  throw new SyntaxError(`Not a rational: "${text}"`);
}
