import { readFileSync } from 'node:fs'
import { history, isolateHistory, redo, redoDepth, undo, undoDepth } from '@codemirror/commands'
import { EditorState, Transaction } from '@codemirror/state'
import { apply, makeDocument, onsets, query, r, toggleCell, treeToGrid, type GridView, type Operation } from '@creamymusic/core'
import { describe, expect, it, vi } from 'vitest'
import { runStudioAgent, studioHost } from '../agent/host.ts'
import { runOutOfHistory, writeSpec } from '../tabs/write.ts'
import { LiveCode, type LiveSnapshot } from './live.ts'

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

  it('an edit with keep says so to onEdit, so the playing pattern is left as it is (B-204)', () => {
    const live = new LiveCode('"bd hh sd hh"')
    const onEdit = vi.fn()
    live.onEdit = onEdit
    const first = ok(live)
    live.edit(toggleCell(first.node, first.view, 'bd', 1), 'arrange', { keep: true })
    const next = ok(live)
    live.edit(toggleCell(next.node, next.view, 'bd', 1))
    expect(onEdit.mock.calls.map(([e]) => e.keep)).toEqual([true, false])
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
  let state = EditorState.create({ doc: code, extensions: [history(), runOutOfHistory(live)] })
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
    delete: (from: number, to: number) => dispatch(state.update({ changes: { from, to }, userEvent: 'delete' })),
    undo: () => undo({ state, dispatch }),
    redo: () => redo({ state, dispatch }),
    undoDepth: () => undoDepth(state),
    redoDepth: () => redoDepth(state),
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

  it('the user deleting everything during a run: undoing all gives the code from before the run, nothing invented', async () => {
    const ed = editor('"bd hh sd hh"')
    await ed.live.group(async () => {
      agentEdit(ed.live, setParam('n2', 'cp'))
      await tick()
      ed.delete(0, ed.text().length)
    })
    expect(ed.text()).toBe('')
    // The agent's edit was removed with the rest, so there is no agent step: one step, the user's deletion.
    expect(ed.undoDepth()).toBe(1)
    expect(undoAll(ed)).toEqual(['"bd hh sd hh"'])
    expect(redoAll(ed)).toEqual([''])
  })

  it('the user writing over the agent\'s edit during a run: that stretch becomes the user\'s', async () => {
    const ed = editor('"bd hh sd hh"')
    await ed.live.group(async () => {
      agentEdit(ed.live, setParam('n2', 'cp'))
      await tick()
      ed.delete(4, 6)
      await tick()
      ed.type(4, 'rim')
      agentEdit(ed.live, setParam('n4', 'cp'))
    })
    expect(ed.text()).toBe('"bd rim sd cp"')
    // Undoing the agent takes away only its later edit (n4); n2 was written over, so it is the user's now.
    expect(undoAll(ed)).toEqual(['"bd rim sd hh"', '"bd hh sd hh"'])
    expect(redoAll(ed)).toEqual(['"bd rim sd hh"', '"bd rim sd cp"'])
  })

  it('the user undoing mid-run: undoing all after the run gives the code from before the run', async () => {
    const ed = editor('"bd hh sd"')
    ed.type(9, ' hh')
    await ed.live.group(async () => {
      agentEdit(ed.live, setParam('n2', 'cp'))
      ed.undo()
      expect(ed.text()).toBe('"bd cp sd"')
    })
    expect(undoAll(ed)).toEqual(['"bd hh sd"', '"bd hh sd hh"'])
    expect(redoAll(ed)).toEqual(['"bd hh sd"', '"bd cp sd"'])
  })

  it('any mix of agent and user edits during a run: undoing all gives the code from before, redoing all the code after (300 seeded cases)', async () => {
    const pieces = ['bd ', 'hh', ' ', 'cp', 'x', '"', '~', 'sd ', '\n', '[', ']', ' oh']
    const sounds = ['cp', 'bd', 'hh', 'rim', 'oh', 'sd']
    for (let seed = 1; seed <= 300; seed++) {
      const rnd = mulberry32(seed)
      const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]
      const start = pick(['"bd hh sd hh"', '"bd [hh hh] sd ~"', 'bd ~ hh ~', '  "bd hh,\n ~ sd"\n'])
      const ed = editor(start)
      const ops: string[] = []
      await ed.live.group(async () => {
        const steps = 1 + Math.floor(rnd() * 10)
        for (let k = 0; k < steps; k++) {
          const r = rnd()
          const len = ed.text().length
          const at = Math.floor(rnd() * (len + 1))
          const to = Math.min(len, at + Math.floor(rnd() * 5))
          try {
            if (r < 0.4) {
              const ids = atoms(ed.live)
              if (ids.length) {
                const id = pick(ids)
                const value = pick(sounds)
                ops.push(`agent ${id}=${value}`)
                agentEdit(ed.live, setParam(id, value))
              }
            } else if (r < 0.6) {
              const piece = pick(pieces)
              ops.push(`type ${at} ${JSON.stringify(piece)}`)
              ed.type(at, piece)
            } else if (r < 0.75) {
              ops.push(`delete ${at}-${to}`)
              ed.delete(at, to)
            } else if (r < 0.8) {
              ops.push('delete all')
              ed.delete(0, len)
            } else if (r < 0.88) {
              ops.push('undo')
              ed.undo()
            } else if (r < 0.92) {
              ops.push('redo')
              ed.redo()
            } else {
              const grid = ok(ed.live)
              ops.push('grid')
              ed.live.edit(toggleCell(grid.node, grid.view, 'bd', 1))
            }
          } catch {
            // An agent edit or a grid click on code that does not evaluate; the studio refuses it the same way.
          }
          if (rnd() < 0.3) await tick()
        }
      })
      const after = ed.text()
      const where = `seed ${seed}, start ${JSON.stringify(start)}: ${ops.join('; ')}`
      expect(ed.live.snapshot().code, where).toBe(after)
      expect(ed.undoDepth(), where).toBeLessThanOrEqual(2)
      expect(undoAll(ed).at(-1) ?? after, where).toBe(start)
      expect(ed.live.snapshot().code, where).toBe(start)
      expect(redoAll(ed).at(-1) ?? start, where).toBe(after)
    }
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

type Editor = ReturnType<typeof editor>

/** Undoes until nothing is left, returning the text after each undo. */
function undoAll(ed: Editor) {
  const seen: string[] = []
  while (ed.undoDepth() > 0 && seen.length < 50) {
    ed.undo()
    seen.push(ed.text())
  }
  return seen
}

function redoAll(ed: Editor) {
  const seen: string[] = []
  while (ed.redoDepth() > 0 && seen.length < 50) {
    ed.redo()
    seen.push(ed.text())
  }
  return seen
}

/** The ids of the atoms in the live tree. */
function atoms(live: LiveCode) {
  const { evaluation } = live.snapshot()
  const ids: string[] = []
  const walk = (n: unknown) => {
    if (!n || typeof n !== 'object') return
    const node = n as { type?: string; id?: string }
    if (node.type === 'atom' && node.id) ids.push(node.id)
    for (const v of Object.values(n)) if (typeof v === 'object') walk(v)
  }
  if (evaluation.ok) walk(evaluation.node)
  return ids
}

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A LiveCode wired to several tabs as EditorTabs and LivePanel wire it: one shown tab, every tab its own
 * EditorState with history, and writes routed by tab id (B-135).
 */
function tabbed(codes: Record<string, string>) {
  const live = new LiveCode()
  const states = new Map(Object.entries(codes).map(([id, code]) => [id, EditorState.create({ doc: code, extensions: [history(), runOutOfHistory(live)] })]))
  let shown = Object.keys(codes)[0]
  const state = (id: string) => {
    const s = states.get(id)
    if (!s) throw new Error('the tab this agent run started in is not open')
    return s
  }
  const dispatch = (id: string, tr: Transaction) => {
    states.set(id, tr.state)
    if (id === shown) live.setCode(tr.state.doc.toString(), id)
  }
  live.write = (text, kind, tab = shown) => {
    const spec = writeSpec(state(tab).doc, text, kind)
    if (spec) dispatch(tab, state(tab).update(spec))
  }
  live.setCode(state(shown).doc.toString(), shown)
  const cmd = (id: string) => ({ state: state(id), dispatch: (tr: Transaction) => dispatch(id, tr) })
  return {
    live,
    text: (id: string) => state(id).doc.toString(),
    show: (id: string) => {
      shown = id
      live.setCode(state(id).doc.toString(), id)
    },
    close: (id: string) => {
      states.delete(id)
      live.closeTab(id)
      if (shown === id) {
        shown = [...states.keys()][0]
        live.setCode(state(shown).doc.toString(), shown)
      }
    },
    /** Another song opens, as App and LivePanel do it: the open song is closed first, then `id` is shown. */
    openSong: (id: string) => {
      live.closeSong(shown.slice(0, shown.indexOf('/')))
      shown = id
      live.setCode(state(id).doc.toString(), id)
    },
    type: (id: string, at: number, insert: string) => dispatch(id, state(id).update({ changes: { from: at, insert }, userEvent: 'input.type' })),
    undo: (id: string) => undo(cmd(id)),
    undoDepth: (id: string) => undoDepth(state(id)),
  }
}

/** An agent edit as studioHost makes it: on the run's own tab. */
const runEdit = (live: LiveCode, op: Operation) => {
  const { evaluation } = live.runSnapshot()
  if (!evaluation.ok) throw new Error('does not evaluate')
  live.replace(apply(makeDocument(evaluation.node), op).root, 'agent')
}

describe('an agent run stays in the tab it started in (B-135)', () => {
  it('switching to tab B mid-run: the run writes only to tab A, B is untouched, one undo in A reverts the run', async () => {
    const t = tabbed({ a: '"bd hh sd hh"', b: '"cp ~ cp ~"' })
    t.type('b', 11, ' ')
    const bDepth = t.undoDepth('b')
    await t.live.group(async () => {
      runEdit(t.live, setParam('n2', 'cp'))
      await tick()
      t.show('b')
      expect(t.live.running).toBe(false)
      await tick()
      runEdit(t.live, setParam('n4', 'cp'))
      // The shown tab and its snapshot are B's.
      expect(t.live.snapshot().code).toBe('"cp ~ cp ~" ')
    })
    expect(t.text('a')).toBe('"bd cp sd cp"')
    expect(t.text('b')).toBe('"cp ~ cp ~" ')
    expect(t.undoDepth('b')).toBe(bDepth)
    expect(t.undoDepth('a')).toBe(1)
    t.undo('a')
    expect(t.text('a')).toBe('"bd hh sd hh"')
    t.undo('b')
    expect(t.text('b')).toBe('"cp ~ cp ~"')
  })

  it('typing and a grid click in tab B mid-run are ordinary undo steps of B, not part of the run', async () => {
    const t = tabbed({ a: '"bd hh sd hh"', b: '"cp ~ cp ~"' })
    await t.live.group(async () => {
      runEdit(t.live, setParam('n2', 'cp'))
      t.show('b')
      t.type('b', 11, ' ')
      const { node, view } = ok(t.live)
      t.live.edit(toggleCell(node, view, 'cp', 1))
      runEdit(t.live, setParam('n4', 'cp'))
    })
    expect(t.text('a')).toBe('"bd cp sd cp"')
    expect(t.text('b')).toBe('"cp cp cp ~" ')
    expect(t.undoDepth('b')).toBe(2)
    expect(t.undoDepth('a')).toBe(1)
    t.undo('b')
    expect(t.text('b')).toBe('"cp ~ cp ~" ')
  })

  it('coming back to tab A mid-run: typing there is the user\'s step, the run\'s edits stay one step', async () => {
    const t = tabbed({ a: '"bd hh sd hh"', b: '"cp ~ cp ~"' })
    await t.live.group(async () => {
      runEdit(t.live, setParam('n2', 'cp'))
      t.show('b')
      runEdit(t.live, setParam('n3', 'rim'))
      t.show('a')
      expect(t.live.running).toBe(true)
      expect(t.live.snapshot().code).toBe('"bd cp rim hh"')
      t.type('a', 13, ' oh')
      runEdit(t.live, setParam('n4', 'cp'))
    })
    expect(t.text('a')).toBe('"bd cp rim cp oh"')
    expect(t.text('b')).toBe('"cp ~ cp ~"')
    expect(t.undoDepth('b')).toBe(0)
    t.undo('a')
    expect(t.text('a')).toBe('"bd hh sd hh oh"')
    t.undo('a')
    expect(t.text('a')).toBe('"bd hh sd hh"')
  })

  it('a studio run whose tab is closed mid-run stops with an error and leaves the other tabs untouched', async () => {
    const t = tabbed({ a: '"bd hh sd hh"', b: '"cp ~ cp ~"', c: '"oh"' })
    t.live.controls = {
      play: () => {}, stop: () => {}, getTempo: () => 0.5, setTempo: () => {},
      listSamples: async () => [{ name: 'cp', variants: 1 }],
    }
    const { replies } = JSON.parse(readFileSync(new URL('../agent/fixtures/openai-claps.json', import.meta.url), 'utf8'))
    const queue = [...replies]
    let requests = 0
    const llm = {
      call: async () => {
        // After the first edit (n2) has landed, the user closes tab A.
        if (requests++ === 3) t.close('a')
        return queue.shift()
      },
    }
    const result = await runStudioAgent(t.live, { provider: { id: 'openai', model: 'm' }, prompt: 'claps', llm })
    expect(result.status).toBe('error')
    expect(result.error).toBe('the tab this agent run started in was closed')
    expect(t.text('b')).toBe('"cp ~ cp ~"')
    expect(t.text('c')).toBe('"oh"')
    expect(t.undoDepth('b')).toBe(0)
    expect(t.undoDepth('c')).toBe(0)
    expect(t.live.snapshot().code).toBe('"cp ~ cp ~"')
    expect(t.live.running).toBe(false)
  })

  it('a tool call after its tab was closed answers with an "Error: ..." result', async () => {
    const { runTool } = await import('@creamymusic/agent-brain')
    const fresh = tabbed({ a: '"bd hh sd hh"', b: '"cp ~ cp ~"' })
    await fresh.live.group(async () => {
      fresh.close('a')
      expect(() => fresh.live.runSnapshot()).toThrow('the tab this agent run started in was closed')
      const r = await runTool('get_tree', {}, studioHost(fresh.live))
      expect(r.isError).toBe(true)
      expect(r.content).toMatch(/^Error: .*the tab this agent run started in was closed$/)
    })
    expect(fresh.text('b')).toBe('"cp ~ cp ~"')
  })
})

describe('the play tool plays the run\'s own tab (B-141)', () => {
  it('with tab B shown mid-run, play is handed tab A\'s snapshot; with A shown, the shown one', async () => {
    const { runTool } = await import('@creamymusic/agent-brain')
    const t = tabbed({ a: '"bd hh sd hh"', b: '"cp ~ cp ~"' })
    const played: LiveSnapshot[] = []
    t.live.controls = {
      play: (snap) => void played.push(snap!), stop: () => {}, getTempo: () => 0.5, setTempo: () => {},
      listSamples: async () => [{ name: 'cp', variants: 1 }],
    }
    const host = studioHost(t.live)
    await t.live.group(async () => {
      runEdit(t.live, setParam('n2', 'cp'))
      expect(await runTool('play', {}, host)).toEqual({ isError: false, content: '{"playing":true}' })
      expect(played[0]).toBe(t.live.snapshot())
      t.show('b')
      expect(await runTool('play', {}, host)).toEqual({ isError: false, content: '{"playing":true}' })
      expect(played[1]).not.toBe(t.live.snapshot())
      expect(played[1]).toMatchObject({ code: '"bd cp sd hh"', source: 'agent' })
      expect(t.live.snapshot().code).toBe('"cp ~ cp ~"')
    })
    // Outside a run, the shown tab's snapshot.
    expect(await runTool('play', {}, host)).toEqual({ isError: false, content: '{"playing":true}' })
    expect(played[2]).toBe(t.live.snapshot())
  })

  it('once the run\'s tab is closed, play answers with an "Error: ..." result and plays nothing', async () => {
    const { runTool } = await import('@creamymusic/agent-brain')
    const t = tabbed({ a: '"bd hh sd hh"', b: '"cp ~ cp ~"' })
    const played: (LiveSnapshot | undefined)[] = []
    t.live.controls = { play: (snap) => void played.push(snap), stop: () => {}, getTempo: () => 0.5, setTempo: () => {}, listSamples: async () => [] }
    await t.live.group(async () => {
      t.close('a')
      const r = await runTool('play', {}, studioHost(t.live))
      expect(r.isError).toBe(true)
      expect(r.content).toMatch(/^Error: .*the tab this agent run started in was closed$/)
    })
    expect(played).toEqual([])
  })
})

describe('an agent run stops when its song is closed (B-139)', () => {
  const controls = { play: () => {}, stop: () => {}, getTempo: () => 0.5, setTempo: () => {}, listSamples: async () => [{ name: 'cp', variants: 1 }] }
  /** A studio run on the claps fixture whose model request `at` never answers; `held` settles when it is made. */
  const heldRun = (live: LiveCode, at: number) => {
    const { replies } = JSON.parse(readFileSync(new URL('../agent/fixtures/openai-claps.json', import.meta.url), 'utf8'))
    const queue = [...replies]
    let requests = 0
    let reached!: () => void
    const held = new Promise<void>((go) => (reached = go))
    live.controls = controls
    const llm = {
      call: async () => {
        if (requests++ === at) {
          reached()
          return new Promise<never>(() => {})
        }
        return queue.shift()
      },
    }
    return { held, run: runStudioAgent(live, { provider: { id: 'openai', model: 'm' }, prompt: 'claps', llm }) }
  }

  it('opening another song mid-request ends the run at once; its edits are one undo step in its own tab', async () => {
    const t = tabbed({ 'A/a': '"bd hh sd hh"', 'A/b': '"oh"', 'B/x': '"cp ~ cp ~"' })
    // The run waits on its third model request, after the first edit (n2) has landed.
    const { held, run } = heldRun(t.live, 2)
    await held
    expect(t.text('A/a')).toBe('"bd cp sd hh"')
    t.openSong('B/x')
    const result = await run
    expect(result.status).toBe('error')
    expect(result.error).toBe('the song this agent run started in was closed')
    expect(t.live.running).toBe(false)
    expect(t.live.snapshot().code).toBe('"cp ~ cp ~"')
    expect(t.undoDepth('B/x')).toBe(0)
    expect(t.text('A/b')).toBe('"oh"')
    // Song A, when it is opened again: the run's edit is there as one undo step, and redo brings it back.
    expect(t.text('A/a')).toBe('"bd cp sd hh"')
    expect(t.undoDepth('A/a')).toBe(1)
    t.undo('A/a')
    expect(t.text('A/a')).toBe('"bd hh sd hh"')
    // The editor is free again: a new run starts and its edits are ordinary run steps.
    t.openSong('A/a')
    await t.live.group(async () => runEdit(t.live, setParam('n4', 'cp')))
    expect(t.text('A/a')).toBe('"bd hh sd cp"')
  })

  it('what the user typed during the run stays their own step; the agent\'s edits are the step above it', async () => {
    const t = tabbed({ 'A/a': '"bd hh sd hh"', 'B/x': '"cp ~ cp ~"' })
    const { held, run } = heldRun(t.live, 2)
    await held
    t.type('A/a', 12, ' oh')
    t.openSong('B/x')
    expect((await run).error).toBe('the song this agent run started in was closed')
    expect(t.text('A/a')).toBe('"bd cp sd hh oh"')
    expect(t.undoDepth('A/a')).toBe(2)
    t.undo('A/a')
    expect(t.text('A/a')).toBe('"bd hh sd hh oh"')
    t.undo('A/a')
    expect(t.text('A/a')).toBe('"bd hh sd hh"')
  })

  it('with another tab of the song shown, the run\'s edits go into its own tab\'s stored state', async () => {
    const t = tabbed({ 'A/a': '"bd hh sd hh"', 'A/b': '"oh"', 'B/x': '"cp ~ cp ~"' })
    const { held, run } = heldRun(t.live, 2)
    await held
    t.show('A/b')
    t.openSong('B/x')
    expect((await run).status).toBe('error')
    expect(t.text('A/b')).toBe('"oh"')
    expect(t.undoDepth('A/b')).toBe(0)
    expect(t.undoDepth('A/a')).toBe(1)
    t.undo('A/a')
    expect(t.text('A/a')).toBe('"bd hh sd hh"')
  })

  it('a tool call after the song was closed answers with an "Error: ..." result, and nothing more is written', async () => {
    const { runTool } = await import('@creamymusic/agent-brain')
    const t = tabbed({ 'A/a': '"bd hh sd hh"', 'B/x': '"cp ~ cp ~"' })
    t.live.controls = controls
    await t.live.group(async () => {
      runEdit(t.live, setParam('n2', 'cp'))
      t.openSong('B/x')
      expect(t.live.stopSignal?.aborted).toBe(true)
      const r = await runTool('get_tree', {}, studioHost(t.live))
      expect(r.isError).toBe(true)
      expect(r.content).toMatch(/^Error: .*the song this agent run started in was closed$/)
      expect(() => runEdit(t.live, setParam('n4', 'cp'))).toThrow('the song this agent run started in was closed')
      // Typing in the new song mid-run is an ordinary undo step there.
      t.type('B/x', 11, ' ')
    })
    expect(t.text('A/a')).toBe('"bd cp sd hh"')
    expect(t.undoDepth('A/a')).toBe(1)
    expect(t.text('B/x')).toBe('"cp ~ cp ~" ')
    expect(t.undoDepth('B/x')).toBe(1)
  })

  it('closing a song the run is not in leaves the run alone', async () => {
    const t = tabbed({ 'A/a': '"bd hh sd hh"', 'B/x': '"cp ~ cp ~"' })
    t.live.closeSong('B')
    await t.live.group(async () => {
      t.live.closeSong('B')
      expect(t.live.stopped).toBeUndefined()
      runEdit(t.live, setParam('n2', 'cp'))
    })
    expect(t.text('A/a')).toBe('"bd cp sd hh"')
  })
})
