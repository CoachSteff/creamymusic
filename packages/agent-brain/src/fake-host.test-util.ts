// Test helpers: a StudioHost with an in-memory song, a tempo and a log of the studio actions, and a Storage for
// the web platform's key store.

import { makeDocument, type PatternDocument } from '@creamymusic/core';
import type { StudioHost } from './tools.ts';

export const beat = (): PatternDocument => makeDocument({
  id: 'q1', type: 'seq', children: [
    { id: 'a1', type: 'atom', value: 'bd' },
    { id: 'a2', type: 'atom', value: 'hh' },
  ],
});

export type FakeHost = StudioHost & { doc: PatternDocument; cps: number; actions: string[] };

export function fakeHost(doc: PatternDocument = beat()): FakeHost {
  const host: FakeHost = {
    doc,
    cps: 0.5,
    actions: [] as string[],
    getDocument: () => host.doc,
    setDocument: (next: PatternDocument) => {
      host.doc = next;
    },
    play: () => void host.actions.push('play'),
    stop: () => void host.actions.push('stop'),
    getTempo: () => host.cps,
    setTempo: (cps: number) => {
      host.cps = cps;
      host.actions.push(`tempo ${cps}`);
    },
    listSamples: () => [{ name: 'bd', variants: 4 }, { name: 'hh', variants: 2 }],
  };
  return host;
}

/** Web Storage in memory, for createWebPlatform in tests. */
export class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() { return this.map.size; }
  clear() { this.map.clear(); }
  getItem(k: string) { return this.map.get(k) ?? null; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  removeItem(k: string) { this.map.delete(k); }
  setItem(k: string, v: string) { this.map.set(k, v); }
  [name: string]: unknown;
}
