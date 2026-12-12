// Deterministic mini-notation text for the parse benchmarks (no Math.random), so every run measures the same text.
// Used by parse.bench.ts (one 2,000-character file) and the root harness, bench/workloads.ts (a 200-line document).

const NAMES = ['bd', 'sn', 'hh', 'oh', 'cp', 'c3', 'e3', 'g#3', 'bd:3', '0', '2', '-1', '~'];
const MODS = ['', '', '', '*2', '/2', '(3,8)', '(5,8,2)', '@3', '!2', '!', '?', '?0.3'];

function generator() {
  let state = 12345;
  const next = (n: number) => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state % n;
  };
  function term(depth: number): string {
    const k = next(10);
    if (depth < 3 && k === 0) return `[${seq(depth + 1, 2 + next(3))}]`;
    if (depth < 3 && k === 1) return `<${seq(depth + 1, 2 + next(3))}>`;
    if (depth < 3 && k === 2) return `[${seq(depth + 1, 2)}, ${seq(depth + 1, 3)}]`;
    return NAMES[next(NAMES.length)];
  }
  function seq(depth: number, n: number): string {
    return Array.from({ length: n }, () => {
      const t = term(depth);
      const m = MODS[next(MODS.length)];
      return depth > 0 && m.startsWith('@') ? t : t + m; // "@" inside <> is a syntax error, so keep it at top level
    }).join(' ');
  }
  return seq;
}

/** About `targetLength` characters of " .\n"-separated groups, padded with rests to exactly that length. */
export function generateSource(targetLength: number): string {
  const seq = generator();
  let source = '';
  while (source.length < targetLength) source += `${source ? ' .\n' : ''}${seq(0, 6)}`;
  source = source.slice(0, source.lastIndexOf('\n', targetLength)).trimEnd();
  if (source.endsWith('.')) source = source.slice(0, -1).trimEnd();
  while (source.length < targetLength) source += targetLength - source.length >= 2 ? ' ~' : ' ';
  return source;
}

/** `lines` lines of six generated steps each, joined as " .\n" groups: one document as an editor would hold it. */
export function generateLines(lines: number): string {
  const seq = generator();
  return Array.from({ length: lines }, () => seq(0, 6)).join(' .\n');
}
