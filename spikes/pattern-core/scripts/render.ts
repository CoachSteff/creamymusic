// npm run render: renders a pattern to out.wav in Node, then reads the file back and prints its checks.

import { readFileSync, writeFileSync } from 'node:fs';
import { parseMini } from '../src/mini.ts';
import { render } from '../src/synth.ts';
import { encodeWav, inspectWav } from '../src/wav.ts';

const SOURCE = '<c3 e3 g3 [a3 g3]>(3,8), [~ hh]*4, bd(2,4)';
const CYCLES = 4;
const CPS = 0.5;
const expected = CYCLES / CPS;

const tree = parseMini(SOURCE);
writeFileSync('out.wav', encodeWav(render(tree, CYCLES, CPS), 44100));

const info = inspectWav(readFileSync('out.wav'));
const diffMs = Math.abs(info.seconds - expected) * 1000;
console.log(`pattern     ${SOURCE}`);
console.log(`file        out.wav, ${info.sampleRate} Hz, ${info.channels} ch, ${info.bitsPerSample}-bit PCM`);
console.log(`duration    ${info.seconds.toFixed(6)} s from header, expected ${expected} s, off by ${diffMs.toFixed(3)} ms`);
console.log(`rms         ${info.rmsDbfs.toFixed(2)} dBFS (needs > -40)`);
const ok = diffMs <= 1 && info.rmsDbfs > -40;
console.log(ok ? 'PASS' : 'FAIL');
process.exit(ok ? 0 : 1);
