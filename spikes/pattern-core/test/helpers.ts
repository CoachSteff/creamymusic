import { query, defragment, type Event } from '../src/query.ts';
import { r, Rational } from '../src/rational.ts';
import type { PatternNode } from '../src/tree.ts';

/** "begin end value", plus the whole span when the event is only a fragment of it. */
export function fmt(e: Event): string {
  const base = `${e.part.begin} ${e.part.end} ${e.value}`;
  return e.whole.begin.eq(e.part.begin) && e.whole.end.eq(e.part.end) ? base : `${base} (whole ${e.whole.begin} ${e.whole.end})`;
}

/** Order-free comparison: events in a stack have no inherent order. */
export const show = (events: Event[]) => events.map(fmt).sort();

/** Queries [0, cycles) as consecutive slices of `step` cycles and joins them. */
export function sliced(tree: PatternNode, cycles: number, step: Rational): Event[] {
  const out: Event[] = [];
  for (let b = r(0); b.lt(r(cycles)); b = b.add(step)) out.push(...query(tree, b, b.add(step).min(r(cycles))));
  return defragment(out);
}
