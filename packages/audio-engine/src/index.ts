export const name = '@creamymusic/audio-engine'

export * from './params.ts'
export { Engine, renderOffline, BLOCK } from './engine.ts'
export type { EngineOptions, RenderOptions } from './engine.ts'
export type { Sample, SampleBank } from './voice.ts'
export { encodeWav, decodeWav } from './wav.ts'
export { soundEvents, noteNumber } from './from-core.ts'
export { renderInBrowser, PROCESSOR_NAME } from './browser.ts'
