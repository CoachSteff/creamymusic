import { describe, expect, it } from 'vitest';
import { RENDER_CYCLES, RENDER_DOC, SEED } from '../test/cases.ts';
import { renderOffline } from './engine.ts';
import { soundEvents } from './from-core.ts';
import { DEFAULT_CPS, DEFAULT_SAMPLE_RATE, frameCount, render } from './render.ts';
import { MAX_CPS, MIN_CPS, query, r } from '@creamymusic/core';

describe('render', () => {
  it('renders cycles / cps × sampleRate frames at the default 0.5 cps and 44.1 kHz', async () => {
    const out = await render(RENDER_DOC, { cycles: RENDER_CYCLES, seed: SEED });
    expect(DEFAULT_CPS).toBe(0.5);
    expect(out).toMatchObject({ cycles: 4, frames: 8 * DEFAULT_SAMPLE_RATE, sampleRate: DEFAULT_SAMPLE_RATE });
    expect(out.channels[0].length).toBe(out.frames);
    expect(out.renderMs).toBeGreaterThan(0);
  });

  it('is the query → soundEvents → renderOffline chain, nothing more', async () => {
    const out = await render(RENDER_DOC, { cycles: 2, cps: 1, sampleRate: 22050, seed: 7 });
    const events = soundEvents(query(RENDER_DOC.root as never, r(0), r(2)), 1);
    const [left, right] = renderOffline(events, { sampleRate: 22050, duration: 2, seed: 7 });
    expect(out.channels[0]).toEqual(left);
    expect(out.channels[1]).toEqual(right);
  });

  it('renders Object.prototype member names as silence, with no bank, an empty one or a loaded one (B-098)', async () => {
    const bank = { samples: { 'bd:0': { sampleRate: 3000, channels: [new Float32Array(300).fill(0.5)] } }, bank: { counts: { bd: 1 }, gains: {} } };
    for (const s of ['constructor', 'valueOf', '__proto__', 'toString', 'hasOwnProperty']) {
      const doc = { version: 1, root: { id: 'root', type: 'atom', value: s } };
      for (const opts of [{}, { samples: {}, bank: { counts: {}, gains: {} } }, bank]) {
        const out = await render(doc, { cycles: 1, sampleRate: 3000, ...opts });
        expect(out.channels.every((c) => c.every((v) => v === 0))).toBe(true);
      }
    }
    const bd = await render({ version: 1, root: { id: 'root', type: 'atom', value: 'bd' } }, { cycles: 1, sampleRate: 3000, ...bank });
    expect(bd.channels[0].some((v) => v !== 0)).toBe(true);
  });

  it('rounds the frame count for tempos that do not divide the sample rate', () => {
    expect(frameCount(4, 0.75, 22050)).toBe(117600);
    expect(frameCount(1, 3, 44100)).toBe(14700);
  });

  it('rejects invalid documents and options', async () => {
    await expect(render({ version: 1, root: { id: 'x', type: 'atom' } }, { cycles: 1 })).rejects.toThrow('Invalid pattern document');
    await expect(render(RENDER_DOC, { cycles: 0 })).rejects.toThrow(RangeError);
    await expect(render(RENDER_DOC, { cycles: 1.5 })).rejects.toThrow(RangeError);
    await expect(render(RENDER_DOC, { cycles: 1, cps: 0 })).rejects.toThrow(RangeError);
    await expect(render(RENDER_DOC, { cycles: 1, sampleRate: 44100.5 })).rejects.toThrow(RangeError);
  });

  it('renders at MIN_CPS and MAX_CPS and refuses a tempo just outside them (B-134)', async () => {
    const sampleRate = 3000;
    expect((await render(RENDER_DOC, { cycles: 1, cps: MIN_CPS, sampleRate })).frames).toBe(frameCount(1, MIN_CPS, sampleRate));
    expect((await render(RENDER_DOC, { cycles: 1, cps: MAX_CPS, sampleRate })).frames).toBe(frameCount(1, MAX_CPS, sampleRate));
    for (const cps of [MIN_CPS - 0.001, MAX_CPS + 0.001, Number.NaN, Infinity]) {
      await expect(render(RENDER_DOC, { cycles: 1, cps, sampleRate })).rejects.toThrow(`cps must be a number from ${MIN_CPS} to ${MAX_CPS}`);
    }
  });
});
