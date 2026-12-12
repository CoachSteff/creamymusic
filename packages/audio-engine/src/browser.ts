// Renders events in the browser: an OfflineAudioContext drives the Engine through an AudioWorklet.

import type { RenderOptions } from './engine.ts';
import type { SoundEvent } from './params.ts';

export const PROCESSOR_NAME = 'creamymusic-engine';

/** `workletUrl` is the bundled worklet.ts module. Returns (left, right) like renderOffline. */
export async function renderInBrowser(
  events: SoundEvent[], opts: RenderOptions & { workletUrl: string },
): Promise<[Float32Array, Float32Array]> {
  const length = Math.round(opts.duration * opts.sampleRate);
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length, sampleRate: opts.sampleRate });
  await ctx.audioWorklet.addModule(opts.workletUrl);
  const node = new AudioWorkletNode(ctx, PROCESSOR_NAME, {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    processorOptions: { events, seed: opts.seed, samples: opts.samples },
  });
  node.connect(ctx.destination);
  const buffer = await ctx.startRendering();
  return [buffer.getChannelData(0), buffer.getChannelData(1)];
}
