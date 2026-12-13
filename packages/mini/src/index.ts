export const name = '@creamymusic/mini'

export { parseMini, parseDocument, MiniSyntaxError, lineColumn, MAX_STEPS } from './parse.ts'
export type { ParseOptions } from './parse.ts'
export { printMini, PrintError, stripSuffix } from './print.ts'
export type { PrintOptions } from './print.ts'
