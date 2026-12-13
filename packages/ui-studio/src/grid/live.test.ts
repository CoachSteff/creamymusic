import { readFileSync } from 'node:fs'
import { history, isolateHistory, redo, undo, undoDepth } from '@codemirror/commands'
import { EditorState, Transaction } from '@codemirror/state'
import { apply, makeDocument, onsets, query, r, toggleCell, treeToGrid, type GridView, type Operation } from '@creamymusic/core'
import { describe, expect, it, vi } from 'vitest'
import { runStudioAgent } from '../agent/host.ts'
import { writeSpec } from '../tabs/write.ts'
import { LiveCode } from './live.ts'

const ok = (live: LiveCode) => {
  const { evaluation } = live.snapshot()
  if (!evaluation.ok) throw new Error('does not evaluate')
  return { node: evaluation.node, view: treeToGrid(evaluation.node) as Extract<GridView, { ok: true }> }
}

describe('LiveCode', () => {
  it('a grid edit applies one operation, writes the code, keeps the quotes and hands on the new tree', () => {
    const live = new LiveCode('  "bd hh sd hh"\n')
    const write = vi.fn()
    const onEdit = vi.fn()
    live.write = write
    live.onEdit = onEdit
    const { node, view } = ok(live)
    live.edit(toggleCell(node, view, 'bd', 1))
    const code = '  "bd hh sd hh,\n ~ bd ~ ~"\n'
    expect(live.applied).toHaveLength(1)
    expect(write).toHaveBeenCalledExactlyOnceWith(code, 'step')
    expect(live.snapshot()).toMatchObject({ code, source: 'grid' })
    const edit = onEdit.mock.calls[0][0]
    expect(edit.code).toBe(code)
    // The spans of the new tree point into the new code.
    const bd = onsets(query(edit.node, r(0), r(1))).filter((e) => e.value === 'bd')
    expect(bd).toHaveLength(2)
    // The ids of the old tree are kept, so the grid's next click targets the same nodes.
    expect(ok(live).view.lanes[0].id).toBe(view.lanes[0].id)
  })

  it('typing replaces the snapshot; the same text again changes nothing', () => {
    const live = new LiveCode()
    const listener = vi.fn()
    live.subscribe(listener)
    live.setCode('bd sd')
    live.setCode('bd sd')
    expect(listener).toHaveBeenCalledTimes(1)
    expect(live.snapshot().source).toBe('code')
  })

  it('code without quotes gets one row per line', () => {
    const live = new LiveCode('bd ~ ~ ~')
    const { node, view } = ok(live)
    live.edit(toggleCell(node, view, 'sd', 0))
    expect(live.snapshot().code).toBe('bd ~ ~ ~,\nsd ~ ~ ~')
  })
})

/** A LiveCode wired to a real CodeMirror state with history, as EditorTabs wires it (B-107). */
function editor(code: string) {
  const live = new LiveCode(code)
  let state = EditorState.create({ doc: code, extensions: [history()] })
  const log: { userEvent?: string; inHistory: boolean; isolate?: string; text: string }[] = []
  const dispatch = (tr: Transaction) => {
    state = tr.state
    log.push({
      userEvent: tr.annotation(Transaction.userEvent),
      inHistory: tr.annotation(Transaction.addToHistory) !== false,
      isolate: tr.annotation(isolateHistory),
      text: state.doc.toString(),
    })
    live.setCode(state.doc.toString())
  }
  live.write = (text, kind) => {
    const spec = writeSpec(state.doc, text, kind)
    if (spec) dispatch(state.update(spec))
  }
  return {
    live,
    log,
    text: () => state.doc.toString(),
    /** The user types `insert` at `at`, as CodeMirror's input handler does. */
    type: (at: number, insert: string) => dispatch(state.update({ changes: { from: at, insert }, userEvent: 'input.type' })),
    undo: () => undo({ state, dispatch }),
    redo: () => redo({ state, dispatch }),
    undoDepth: () => undoDepth(state),
  }
}

const setParam = (id: string, value: string) => ({ op: 'set-param', id, param: 'value', value }) as Operation
const agentEdit = (live: LiveCode, op: Operation) => {
  const { evaluation } = live.snapshot()
  if (!evaluation.ok) throw new Error('does not evaluate')
  live.replace(apply(makeDocument(evaluation.node), op).root, 'agent')
}
const tick = () => new Promise((r) => setTimeout(r))

describe('LiveCode.group keeps user edits out of the agent\'s undo step (B-107)', () => {
  it('typing during a run is its own undo step: one undo reverts only the agent, the typing stays', async () => {
    const ed = editor('"bd hh sd hh"')
    await ed.live.group(async () => {
      agentEdit(ed.live, setParam('n2', 'cp'))
      await tick()
      ed.type(12, ' oh')
      await tick()
      agentEdit(ed.live, setParam('n4', 'cp'))
    })
    expect(ed.text()).toBe('"bd cp sd cp oh"')
    expect(ed.undoDepth()).toBe(2)
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh oh"')
    expect(ed.live.snapshot().code).toBe('"bd hh sd hh oh"')
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh"')
    ed.redo()
    ed.redo()
    expect(ed.text()).toBe('"bd cp sd cp oh"')
  })

  it('a grid click during a run is its own undo step and stays when the agent is undone', async () => {
    const ed = editor('"bd hh sd hh"')
    await ed.live.group(async () => {
      agentEdit(ed.live, setParam('n2', 'cp'))
      const { node, view } = ok(ed.live)
      ed.live.edit(toggleCell(node, view, 'bd', 1))
    })
    expect(ed.text()).toBe('"bd cp sd hh,\n ~ bd ~ ~"')
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh,\n ~ bd ~ ~"')
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh"')
  })

  it('the agent\'s undo step carries userEvent input.agent, its steps stay out of the history', async () => {
    const ed = editor('"bd hh sd hh"')
    await ed.live.group(async () => {
      agentEdit(ed.live, setParam('n2', 'cp'))
      agentEdit(ed.live, setParam('n4', 'cp'))
    })
    const kept = ed.log.filter((t) => t.inHistory)
    expect(kept).toEqual([{ userEvent: 'input.agent', inHistory: true, isolate: 'full', text: '"bd cp sd cp"' }])
    expect(ed.log.filter((t) => !t.inHistory).every((t) => t.userEvent === 'input.agent')).toBe(true)
    expect(ed.undoDepth()).toBe(1)
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh"')
  })

  it('a run that throws midway still leaves its partial edits as one undo step, and the error comes out', async () => {
    const ed = editor('"bd hh sd hh"')
    const run = ed.live.group(async () => {
      agentEdit(ed.live, setParam('n2', 'cp'))
      agentEdit(ed.live, setParam('n3', 'rim'))
      throw new Error('the model went away')
    })
    await expect(run).rejects.toThrow('the model went away')
    expect(ed.text()).toBe('"bd cp rim hh"')
    expect(ed.undoDepth()).toBe(1)
    expect(ed.log.filter((t) => t.inHistory).map((t) => t.userEvent)).toEqual(['input.agent'])
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh"')
    // The group is closed, so a later run can start.
    await ed.live.group(async () => agentEdit(ed.live, setParam('n1', 'cp')))
    expect(ed.text()).toBe('"cp hh sd hh"')
  })

  it('a studio agent run whose model call fails midway returns the error, and its edits are one undo step', async () => {
    const ed = editor('"bd hh sd hh"')
    ed.live.controls = {
      play: () => {}, stop: () => {}, getTempo: () => 0.5, setTempo: () => {},
      listSamples: async () => [{ name: 'cp', variants: 1 }],
    }
    const { replies } = JSON.parse(readFileSync(new URL('../agent/fixtures/openai-claps.json', import.meta.url), 'utf8'))
    const queue = replies.slice(0, 2)
    const llm = {
      call: async () => {
        if (!queue.length) throw new Error('the connection dropped')
        return queue.shift()
      },
    }
    const result = await runStudioAgent(ed.live, { provider: { id: 'openai', model: 'm' }, prompt: 'claps', llm })
    expect(result).toMatchObject({ status: 'error', error: 'the connection dropped' })
    expect(ed.text()).toBe('"bd cp sd hh"')
    expect(ed.undoDepth()).toBe(1)
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh"')
  })

  it('a user edit straight after the run does not join the agent\'s step', async () => {
    const ed = editor('"bd hh sd hh"')
    await ed.live.group(async () => agentEdit(ed.live, setParam('n2', 'cp')))
    ed.type(12, ' oh')
    ed.undo()
    expect(ed.text()).toBe('"bd cp sd hh"')
    ed.undo()
    expect(ed.text()).toBe('"bd hh sd hh"')
  })
})
