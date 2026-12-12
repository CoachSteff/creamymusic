import { describe, expect, it } from 'vitest';
import { RENDER_CYCLES, RENDER_DOC, SEED } from '../test/cases.ts';
import { renderOffline } from './engine.ts';
import { soundEvents } from './from-core.ts';
import { DEFAULT_CPS, DEFAULT_SAMPLE_RATE, frameCount, render } from './render.ts';
import { query, r } from '@creamymusic/core';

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
});
