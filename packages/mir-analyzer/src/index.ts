export const name = '@creamymusic/mir-analyzer'

export { analyseTree, noteOf } from './tree.ts'
export type { TreeAnalysis } from './tree.ts'
export { findKey, MAJOR_PROFILE, MINOR_PROFILE, MAJOR_SCALE, MINOR_SCALE } from './key.ts'
export type { Key, Mode } from './key.ts'
export { analyseBuffer, FRAME_SIZE, BARK_BANDS } from './buffer.ts'
export type { BufferAnalysis } from './buffer.ts'
