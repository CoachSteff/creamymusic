// Note values (B-023). A number is a MIDI note; a name such as "c4", "eb3" or "f#5" is a note, with octave 3 when
// none is written (so "c" is 48). The audio engine plays values by this rule and the piano roll draws them by it.

const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const NOTE = /^([a-g])(#|b|s|f)?(-?\d+)?$/i;

/** "c4" → 60, "a4" → 69, "eb3" → 51; undefined for any other string. */
export function noteNumber(name: string): number | undefined {
  const m = NOTE.exec(name);
  if (!m) return undefined;
  const accidental = m[2] === '#' || m[2] === 's' ? 1 : m[2] === 'b' || m[2] === 'f' ? -1 : 0;
  return 12 * (Number(m[3] ?? 3) + 1) + STEP[m[1].toLowerCase()] + accidental;
}

const SHARPS = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
const FLATS = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b'];

/** The name of MIDI note `n` with its octave: 60 → "c4", 61 → "c#4" (or "db4" with `flats`). */
export function noteName(n: number, flats = false): string {
  const pc = ((n % 12) + 12) % 12;
  return `${(flats ? FLATS : SHARPS)[pc]}${Math.floor(n / 12) - 1}`;
}
