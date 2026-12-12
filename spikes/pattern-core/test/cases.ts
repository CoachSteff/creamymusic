// Mini-notation behaviour cases with hand-written expected events over cycles 0 to 4.
// Each event is "begin end value" (whole = part). Every case cites where the behaviour is documented.
// Sources were read as behaviour only, never as code (docs/clean-room.md):
//   SMN  = https://strudel.cc/learn/mini-notation/
//   TMN  = https://tidalcycles.org/docs/reference/mini_notation
//   TOUS = G. Toussaint, "The Euclidean Algorithm Generates Traditional Musical Rhythms", BRIDGES 2005

export type Case = { mini: string; source: string; expected: string[] };

const X38 = ['0 1/8', '3/8 1/2', '3/4 7/8', '1 9/8', '11/8 3/2', '7/4 15/8',
  '2 17/8', '19/8 5/2', '11/4 23/8', '3 25/8', '27/8 7/2', '15/4 31/8'];
const AT3 = ['0 3/4 a', '3/4 1 b', '1 7/4 a', '7/4 2 b', '2 11/4 a', '11/4 3 b', '3 15/4 a', '15/4 4 b'];
const ABCD_SLOW4 = ['0 1 a', '1 2 b', '2 3 c', '3 4 d'];
const BD_ALT = ['0 1/2 bd', '1/2 1 sd', '1 3/2 bd', '3/2 2 hh', '2 5/2 bd', '5/2 3 cp', '3 7/2 bd', '7/2 4 sd'];
const CHORD = ['0 1 g3', '0 1 b3', '0 1 e4', '1 2 g3', '1 2 b3', '1 2 e4',
  '2 3 g3', '2 3 b3', '2 3 e4', '3 4 g3', '3 4 b3', '3 4 e4'];
const RESTS = ['0 1/4 a', '1/2 3/4 b', '1 5/4 a', '3/2 7/4 b', '2 9/4 a', '5/2 11/4 b', '3 13/4 a', '7/2 15/4 b'];

export const CASES: Case[] = [
  {
    mini: 'a b c',
    source: 'SMN #sequences-of-events-in-a-cycle: "separating them with spaces" fits them into one cycle',
    expected: ['0 1/3 a', '1/3 2/3 b', '2/3 1 c', '1 4/3 a', '4/3 5/3 b', '5/3 2 c',
      '2 7/3 a', '7/3 8/3 b', '8/3 3 c', '3 10/3 a', '10/3 11/3 b', '11/3 4 c'],
  },
  {
    mini: 'a [b c]',
    source: 'SMN #subdividing-time-with-bracket-nesting: a bracket takes the length of one outer event',
    expected: ['0 1/2 a', '1/2 3/4 b', '3/4 1 c', '1 3/2 a', '3/2 7/4 b', '7/4 2 c',
      '2 5/2 a', '5/2 11/4 b', '11/4 3 c', '3 7/2 a', '7/2 15/4 b', '15/4 4 c'],
  },
  {
    mini: '[a b]*2',
    source: 'SMN #multiplication: "*2" plays the sequence twice per cycle',
    expected: ['0 1/4 a', '1/4 1/2 b', '1/2 3/4 a', '3/4 1 b', '1 5/4 a', '5/4 3/2 b', '3/2 7/4 a', '7/4 2 b',
      '2 9/4 a', '9/4 5/2 b', '5/2 11/4 a', '11/4 3 b', '3 13/4 a', '13/4 7/2 b', '7/2 15/4 a', '15/4 4 b'],
  },
  {
    mini: '[a b c d]/2',
    source: 'SMN #division: "/2" plays the sequence over the course of two cycles',
    expected: ['0 1/2 a', '1/2 1 b', '1 3/2 c', '3/2 2 d', '2 5/2 a', '5/2 3 b', '3 7/2 c', '7/2 4 d'],
  },
  {
    mini: '<a b c d>',
    source: 'SMN #angle-brackets: one event per cycle, sequence length set by the number of events',
    expected: ABCD_SLOW4,
  },
  {
    mini: '[a b c d]/4',
    source: 'SMN #angle-brackets: "<e5 b4 d5 c5>" is documented as equal to "[e5 b4 d5 c5]/4"',
    expected: ABCD_SLOW4,
  },
  {
    mini: 'bd <sd hh cp>',
    source: 'TMN table, "< >": "bd <sd hh cp>" equals slow 3 "bd sd bd hh bd cp"',
    expected: BD_ALT,
  },
  {
    mini: '[bd sd bd hh bd cp]/3',
    source: 'TMN table, "< >": the slow 3 side of the documented equality',
    expected: BD_ALT,
  },
  {
    mini: '[g3,b3,e4]',
    source: 'SMN #parallel--polyphony: commas play events at the same time (a chord)',
    expected: CHORD,
  },
  {
    mini: 'g3,b3,e4',
    source: 'SMN #parallel--polyphony: "g3,b3,e4" is shown as equal to "[g3,b3,e4]"',
    expected: CHORD,
  },
  {
    mini: 'a ~ b ~',
    source: 'SMN #rests: "~" represents a rest',
    expected: RESTS,
  },
  {
    mini: 'a - b -',
    source: 'SMN #rests: "-" means the same as "~"',
    expected: RESTS,
  },
  {
    mini: 'a@3 b',
    source: 'SMN #elongation: "@" sets the temporal weight of a sequence child, default weight 1',
    expected: AT3,
  },
  {
    mini: 'a _ _ b',
    source: 'TMN table, "@" and "_": "superpiano@3 superpiano" equals "superpiano _ _ superpiano"',
    expected: AT3,
  },
  {
    mini: 'a!3 b',
    source: 'TMN table, "!": "bd!3 sd" equals "bd bd bd sd"',
    expected: ['0 1/4 a', '1/4 1/2 a', '1/2 3/4 a', '3/4 1 b', '1 5/4 a', '5/4 3/2 a', '3/2 7/4 a', '7/4 2 b',
      '2 9/4 a', '9/4 5/2 a', '5/2 11/4 a', '11/4 3 b', '3 13/4 a', '13/4 7/2 a', '7/2 15/4 a', '15/4 4 b'],
  },
  {
    mini: '[g3,b3,e4]!2',
    source: 'SMN #replication: "!" repeats without speeding up, example "[g3,b3,e4]!2"',
    expected: [
      '0 1/2 g3', '0 1/2 b3', '0 1/2 e4', '1/2 1 g3', '1/2 1 b3', '1/2 1 e4',
      '1 3/2 g3', '1 3/2 b3', '1 3/2 e4', '3/2 2 g3', '3/2 2 b3', '3/2 2 e4',
      '2 5/2 g3', '2 5/2 b3', '2 5/2 e4', '5/2 3 g3', '5/2 3 b3', '5/2 3 e4',
      '3 7/2 g3', '3 7/2 b3', '3 7/2 e4', '7/2 4 g3', '7/2 4 b3', '7/2 4 e4',
    ],
  },
  {
    mini: 'bd(3,8)',
    source: 'TMN #euclidian-sequence-offset: (3,8) is "x ~ ~ x ~ ~ x ~"; TOUS E(3,8) = [x . . x . . x .]',
    expected: X38.map((s) => `${s} bd`),
  },
  {
    mini: 'bd(3,8,1)',
    source: 'TMN #euclidian-sequence-offset: (3,8,1) is "~ ~ x ~ ~ x ~ x", offset moves the pattern left',
    expected: ['1/4 3/8', '5/8 3/4', '7/8 1', '5/4 11/8', '13/8 7/4', '15/8 2',
      '9/4 19/8', '21/8 11/4', '23/8 3', '13/4 27/8', '29/8 15/4', '31/8 4'].map((s) => `${s} bd`),
  },
  {
    mini: 'bd(3,8,2)',
    source: 'TMN #euclidian-sequence-offset: (3,8,2) is "~ x ~ ~ x ~ x ~"',
    expected: ['1/8 1/4', '1/2 5/8', '3/4 7/8', '9/8 5/4', '3/2 13/8', '7/4 15/8',
      '17/8 9/4', '5/2 21/8', '11/4 23/8', '25/8 13/4', '7/2 29/8', '15/4 31/8'].map((s) => `${s} bd`),
  },
  {
    mini: 'bd(3,8,3)',
    source: 'TMN #euclidian-sequence-offset: (3,8,3) is "x ~ ~ x ~ x ~ ~"',
    expected: ['0 1/8', '3/8 1/2', '5/8 3/4', '1 9/8', '11/8 3/2', '13/8 7/4',
      '2 17/8', '19/8 5/2', '21/8 11/4', '3 25/8', '27/8 7/2', '29/8 15/4'].map((s) => `${s} bd`),
  },
  {
    mini: 'bd(5,8)',
    source: 'TOUS: E(5,8) = [x . x x . x x .] (cinquillo)',
    expected: ['0 1/8', '1/4 3/8', '3/8 1/2', '5/8 3/4', '3/4 7/8',
      '1 9/8', '5/4 11/8', '11/8 3/2', '13/8 7/4', '7/4 15/8',
      '2 17/8', '9/4 19/8', '19/8 5/2', '21/8 11/4', '11/4 23/8',
      '3 25/8', '13/4 27/8', '27/8 7/2', '29/8 15/4', '15/4 31/8'].map((s) => `${s} bd`),
  },
  {
    mini: 'bd(2,5)',
    source: 'TOUS: E(2,5) = [x . x . .]',
    expected: ['0 1/5', '2/5 3/5', '1 6/5', '7/5 8/5', '2 11/5', '12/5 13/5', '3 16/5', '17/5 18/5']
      .map((s) => `${s} bd`),
  },
  {
    mini: 'bd(3,4)',
    source: 'TOUS: E(3,4) = [x . x x] (cumbia, calypso)',
    expected: ['0 1/4', '1/2 3/4', '3/4 1', '1 5/4', '3/2 7/4', '7/4 2',
      '2 9/4', '5/2 11/4', '11/4 3', '3 13/4', '7/2 15/4', '15/4 4'].map((s) => `${s} bd`),
  },
];
