// Turns the editor's code into a pattern. For now the code is one mini-notation string, with or without the
// surrounding double quotes ("bd hh sd hh"). Errors carry line and column in the editor's own text.

import type { PatternNode } from '@creamymusic/core'
import { lineColumn, MiniSyntaxError, parseMini } from '@creamymusic/mini'

export type Evaluation =
  | {
      ok: true
      node: PatternNode
      /** Where the mini-notation starts in the code: add it to node spans. */
      offset: number
      /** Where it ends: the code from `offset` to `end` is the mini-notation. */
      end: number
    }
  | { ok: false; line: number; column: number; reason: string }

export function evaluate(code: string): Evaluation {
  let start = 0
  let end = code.length
  while (start < end && /\s/.test(code[start])) start++
  while (end > start && /\s/.test(code[end - 1])) end--
  if (end - start >= 2 && code[start] === '"' && code[end - 1] === '"') {
    start++
    end--
  } else if (code[start] === '"') {
    return { ok: false, ...lineColumn(code, end), reason: 'Missing closing "' }
  }
  try {
    return { ok: true, node: parseMini(code.slice(start, end)), offset: start, end }
  } catch (e) {
    if (!(e instanceof MiniSyntaxError)) throw e
    return { ok: false, ...lineColumn(code, start + e.offset), reason: e.reason }
  }
}
