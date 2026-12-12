import { makeDocument, type PatternDocument } from './tree.ts';

/** A tree that uses every node type, with weights and source spans. Used by the tests. */
export const fixture = (): PatternDocument => makeDocument({
  id: 's0', type: 'stack', children: [
    { id: 'q1', type: 'seq', span: { start: 0, end: 24 }, children: [
      { id: 'a1', type: 'atom', value: 'bd', span: { start: 0, end: 2 } },
      { id: 'e1', type: 'euclid', pulses: 3, steps: 8, rotation: 0, child: { id: 'a2', type: 'atom', value: 'hh' } },
      { id: 'alt1', type: 'alternate', children: [
        { id: 'a3', type: 'atom', value: 'c3' },
        { id: 'a4', type: 'atom', value: 'e3' },
      ] },
    ] },
    { id: 'f1', type: 'fast', factor: '2', child: {
      id: 'q2', type: 'seq', weights: ['1', '2'], children: [
        { id: 'a5', type: 'atom', value: 60 },
        { id: 'z1', type: 'silence' },
      ],
    } },
    { id: 'v1', type: 'every', n: 3, transform: { op: 'rev' }, child: {
      id: 'sl1', type: 'slow', factor: '3/2', child: { id: 'q3', type: 'seq', children: [
        { id: 'a6', type: 'atom', value: 'sn' },
        { id: 'a8', type: 'atom', value: 'cp' },
      ] },
    } },
    { id: 'r1', type: 'rev', child: { id: 'q4', type: 'seq', children: [
      { id: 'a7', type: 'atom', value: 'lt' },
      { id: 'a9', type: 'atom', value: 'ht' },
    ] } },
  ],
});
