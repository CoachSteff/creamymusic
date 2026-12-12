// The browser path: an AudioWorkletProcessor that runs the very same Engine as the Node renderer.
// Bundle this file as an ES module and pass its URL to renderInBrowser (see browser.ts).

import { Engine } from './engine.ts';
import type { SoundEvent } from './params.ts';
import type { SampleBank } from './voice.ts';

// The AudioWorkletGlobalScope is not in TypeScript's DOM library, so declare the parts used here.
declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort; }
declare function registerProcessor(name: string, ctor: new (options: { processorOptions?: unknown }) => unknown): void;

export type ProcessorOptions = { events?: SoundEvent[]; seed?: number; samples?: SampleBank };
export { PROCESSOR_NAME } from './browser.ts';
import { PROCESSOR_NAME } from './browser.ts';

class EngineProcessor extends AudioWorkletProcessor {
  private readonly engine: Engine;
  constructor(options: { processorOptions?: unknown }) {
    super();
    const o = (options.processorOptions ?? {}) as ProcessorOptions;
    this.engine = new Engine({ sampleRate, seed: o.seed, samples: o.samples });
    this.engine.schedule(o.events ?? []);
    this.port.onmessage = (m: MessageEvent<{ events: SoundEvent[] }>) => this.engine.schedule(m.data.events);
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const [left, right] = outputs[0];
    this.engine.process(left, right ?? new Float32Array(left.length));
    return true;
  }
}

registerProcessor(PROCESSOR_NAME, EngineProcessor);
