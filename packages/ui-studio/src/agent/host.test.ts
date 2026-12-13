import { readFileSync } from 'node:fs'
import { runTool } from '@creamymusic/agent-brain'
import { describe, expect, it, vi } from 'vitest'
import { LiveCode, type LiveControls, type WriteHistory } from '../grid/live.ts'
import type { Midi, MidiConnection } from '@creamymusic/platform'
import { runStudioAgent, studioHost } from './host.ts'

type Fixture = { provider: 'openai'; model: string; prompt: string; replies: unknown[] }
const fixture = (name: string): Fixture => JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'))

/** A LiveCode wired as the studio wires it: the editor echoes every write back through setCode. */
function studio(code = '"bd hh sd hh"') {
  const live = new LiveCode(code)
  const writes: [string, WriteHistory | undefined][] = []
  live.write = (text, history) => {
    writes.push([text, history])
    live.setCode(text)
  }
  const swaps: string[] = []
  live.onEdit = ({ code: text }) => void swaps.push(text)
  const actions: string[] = []
  let cps = 0.5
  const controls: LiveControls = {
    play: () => void actions.push('play'),
    stop: () => void actions.push('stop'),
    getTempo: () => cps,
    setTempo: (c) => {
      cps = c
      actions.push(`tempo ${c}`)
    },
    listSamples: async () => [{ name: 'bd', variants: 1 }, { name: 'cp', variants: 1 }],
  }
  live.controls = controls
  return { live, writes, swaps, actions }
}

const replay = (replies: unknown[]) => {
  const queue = [...replies]
  return { call: vi.fn(async () => queue.shift()) }
}

describe('studioHost', () => {
  it('reads the live code as a document and lends the transport to the tools', async () => {
    const { live, actions } = studio()
    const host = studioHost(live)
    const tree = JSON.parse((await runTool('get_tree', {}, host)).content)
    expect(tree.root.children.map((c: { id: string; value: string }) => `${c.id}=${c.value}`)).toEqual(['n1=bd', 'n2=hh', 'n3=sd', 'n4=hh'])
    expect(await runTool('play', {}, host)).toEqual({ isError: false, content: '{"playing":true}' })
    expect(await runTool('set_tempo', { cps: 1 }, host)).toEqual({ isError: false, content: '{"cps":1}' })
    expect((await runTool('stop', {}, host)).isError).toBe(false)
    expect(actions).toEqual(['play', 'tempo 1', 'stop'])
    expect(JSON.parse((await runTool('list_samples', {}, host)).content).samples.map((s: { name: string }) => s.name)).toEqual(['bd', 'cp'])
  })

  it('an applied operation prints into the code and swaps the pattern, like a grid click', async () => {
    const { live, writes, swaps } = studio('  "bd hh sd hh"\n')
    const result = await runTool('apply_operation', { operation: { op: 'set-param', id: 'n2', param: 'value', value: 'cp' } }, studioHost(live))
    expect(result.isError).toBe(false)
    expect(live.snapshot()).toMatchObject({ code: '  "bd cp sd hh"\n', source: 'agent' })
    expect(writes).toEqual([['  "bd cp sd hh"\n', 'step']])
    expect(swaps).toEqual(['  "bd cp sd hh"\n'])
  })

  it('code that does not evaluate is an error result, not a throw', async () => {
    const { live } = studio('"bd [hh"')
    const result = await runTool('get_tree', {}, studioHost(live))
    expect(result.isError).toBe(true)
    expect(result.content).toMatch(/^Error: get_tree failed: the code does not evaluate \(line 1, column 8/)
  })

  // B-114: rev and every exist in the tree but have no mini-notation, and the studio's song is its code. The agent
  // is the only way such a node could reach the code view and the panels; it is refused there, with the reason.
  for (const node of [
    { id: 'v', type: 'rev', child: { id: 'q', type: 'atom', value: 'bd' } },
    { id: 'v', type: 'every', n: 2, transform: { op: 'rev' }, child: { id: 'q', type: 'atom', value: 'bd' } },
  ]) {
    it(`an operation that would write ${node.type} into the code is refused, and nothing changes`, async () => {
      const { live, writes, swaps } = studio()
      const before = live.snapshot()
      const result = await runTool('apply_operation', { operation: { op: 'replace', id: 'n2', node } }, studioHost(live))
      expect(result.isError).toBe(true)
      expect(result.content).toContain(`the operation was not applied: node v: a ${node.type} node has no mini-notation form`)
      expect(live.snapshot()).toBe(before)
      expect(writes).toEqual([])
      expect(swaps).toEqual([])
    })
  }

  it('without the transport the studio actions fail readably', async () => {
    const live = new LiveCode('"bd"')
    expect(await runTool('play', {}, studioHost(live))).toEqual({ isError: true, content: 'Error: play failed: the studio transport is not ready yet' })
  })

  it('connects MIDI once per host, on the first MIDI call, and again only after a failed connect (B-164)', async () => {
    const sent: number[][] = []
    const connection: MidiConnection = {
      inputs: () => [],
      outputs: () => [{ id: 'out-1', name: 'Fake synth', manufacturer: 'Test', direction: 'output' }],
      send: (_id, data) => void sent.push([...data]),
      onMessage: () => () => {},
      onInputsChange: () => () => {},
      onOutputsChange: () => () => {},
    }
    let refuse = true
    const connect = vi.fn(async () => {
      if (refuse) throw new Error('MIDI permission was refused')
      return connection
    })
    const midi: Midi = { capability: async () => ({ status: 'available' }), connect }
    const host = studioHost(studio().live, midi)
    expect(connect).not.toHaveBeenCalled()
    expect((await runTool('list_midi_outputs', {}, host)).content).toBe('Error: list_midi_outputs failed: MIDI permission was refused')
    refuse = false
    expect((await runTool('list_midi_outputs', {}, host)).isError).toBe(false)
    expect((await runTool('send_midi_note', { output: 'out-1', note: 60 }, host)).isError).toBe(false)
    expect((await runTool('send_midi_all_notes_off', { output: 'out-1', channel: 1 }, host)).isError).toBe(false)
    expect(connect).toHaveBeenCalledTimes(2)
    expect(sent).toEqual([[0x90, 60, 100], [0x80, 60, 0], [0xb0, 123, 0]])
    // A new run gets a new host, and so its own connection.
    await runTool('list_midi_outputs', {}, studioHost(studio().live, midi))
    expect(connect).toHaveBeenCalledTimes(3)
  })
})

describe('runStudioAgent', () => {
  it('replays a recorded run: the code changes, the pattern swaps per edit, and the run is one undo step', async () => {
    const f = fixture('openai-claps.json')
    const { live, writes, swaps } = studio()
    const llm = replay(f.replies)
    const run = await runStudioAgent(live, { provider: { id: f.provider, model: f.model }, prompt: f.prompt, llm })
    expect(run.status).toBe('done')
    expect(run.text).toBe('Done: steps 2 and 4 (n2, n4) now play cp.')
    expect(llm.call).toHaveBeenCalledTimes(4)
    expect(live.snapshot()).toMatchObject({ code: '"bd cp sd cp"', source: 'agent' })
    // Each edit is swapped in as it lands; none of them enter the history until the run ends as one step.
    expect(swaps).toEqual(['"bd cp sd hh"', '"bd cp sd cp"'])
    expect(writes).toEqual([
      ['"bd cp sd hh"', 'none'],
      ['"bd cp sd cp"', 'none'],
      ['"bd hh sd hh"', 'none'],
      ['"bd cp sd cp"', 'agent'],
    ])
    const results = run.messages.flatMap((m) => (m.role === 'tool' ? m.results : []))
    expect(results.map((r) => [r.name, r.isError])).toEqual([
      ['get_tree', false], ['list_samples', false], ['apply_operation', false], ['apply_operation', false],
    ])
  })

  it('a refused operation leaves the code untouched and hands the error to the model', async () => {
    const f = fixture('openai-refused.json')
    const { live, writes, swaps } = studio()
    const run = await runStudioAgent(live, { provider: { id: f.provider, model: f.model }, prompt: f.prompt, llm: replay(f.replies) })
    expect(run.status).toBe('done')
    const [result] = run.messages.flatMap((m) => (m.role === 'tool' ? m.results : []))
    expect(result).toMatchObject({ name: 'apply_operation', isError: true })
    expect(result.content).toBe('Error: the operation was not applied.\nunknown param "volume" for atom at /param; did you mean "value"?')
    expect(live.snapshot().code).toBe('"bd hh sd hh"')
    expect(writes).toEqual([])
    expect(swaps).toEqual([])
  })

  it('a second run cannot start while one is editing', async () => {
    const { live } = studio()
    let release!: () => void
    const first = live.group(() => new Promise<void>((r) => (release = r)))
    await expect(runStudioAgent(live, { provider: { id: 'openai', model: 'm' }, prompt: 'x', llm: replay([]) }))
      .rejects.toThrow('an agent run is already editing the code')
    release()
    await first
  })
})
