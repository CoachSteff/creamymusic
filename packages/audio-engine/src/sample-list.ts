// What a loaded bank offers by name, as the studio's instrument list and the agent's list_samples show it (B-163).

import { noteName } from '@creamymusic/core';
import { DEFAULT_ROOT, sampleKey, type BankIndex } from './bank.ts';

/** A root note as a MIDI number and its name, C4 being 60: 36 is "C2". */
export type SampleRoot = { midi: number; note: string };

/**
 * One sound of the bank. `root` is there only when the manifest gives the sound or one of its files a root other
 * than C4: one root when every variant shares it, else one per variant, in variant order (an unrooted variant at C4).
 */
export type SampleEntry = { name: string; variants: number; root?: SampleRoot | SampleRoot[] };

export const sampleRoot = (midi: number): SampleRoot => ({ midi, note: noteName(midi).toUpperCase() });

/** The bank's sounds in manifest order, each with its variant count and root. */
export function sampleList(index: BankIndex): SampleEntry[] {
  return Object.entries(index.counts).map(([name, variants]) => {
    const midis = Array.from({ length: variants }, (_, i) => {
      const key = sampleKey(name, i);
      return index.roots && Object.hasOwn(index.roots, key) ? index.roots[key] : DEFAULT_ROOT;
    });
    if (midis.every((m) => m === DEFAULT_ROOT)) return { name, variants };
    return { name, variants, root: midis.every((m) => m === midis[0]) ? sampleRoot(midis[0]) : midis.map(sampleRoot) };
  });
}

/** The root as the studio writes it beside a sound: "C2", or "C2, C3" for a sound whose files differ. */
export function rootLabel(root: SampleRoot | SampleRoot[]): string {
  return (Array.isArray(root) ? root : [root]).map((r) => r.note).join(', ');
}
