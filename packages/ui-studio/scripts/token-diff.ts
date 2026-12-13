// B-240: compares two computed custom-property dumps (scripts/capture-tokens.ts). A value counts as unchanged only
// when both its spelling (raw) and its resolved value are the same, so a light-dark() value whose colour flips with
// the color-scheme is CHANGED even though its raw text is not.

export type Token = { raw: string; resolved: string }
export type Dump = Record<string, Record<string, Token>>
export type Kind = 'added' | 'removed' | 'same value, new spelling' | 'CHANGED'
export type Row = { scope: string; property: string; before?: Token; after?: Token; kind: Kind }

// Equal spelling and value, or absent on both sides.
const same = (x?: Token, y?: Token) => (!x && !y) || (!!x && !!y && x.raw === y.raw && x.resolved === y.resolved)

export function diffDumps(a: Dump, b: Dump): Row[] {
  const rows: Row[] = []
  for (const scope of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const A = a[scope] ?? {}, B = b[scope] ?? {}
    for (const p of [...new Set([...Object.keys(A), ...Object.keys(B)])].sort()) {
      const x = A[p], y = B[p]
      // A property inherited unchanged from :root (spelling and value) is reported once, on :root.
      if (scope !== ':root' && (a[':root']?.[p] || b[':root']?.[p]) && same(x, a[':root']?.[p]) && same(y, b[':root']?.[p])) continue
      if (same(x, y)) continue
      const kind: Kind = !x ? 'added' : !y ? 'removed' : x.resolved === y.resolved ? 'same value, new spelling' : 'CHANGED'
      rows.push({ scope, property: p, before: x, after: y, kind })
    }
  }
  return rows
}
