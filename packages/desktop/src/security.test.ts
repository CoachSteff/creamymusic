import { beforeEach, describe, expect, it, vi } from 'vitest'

// Criterion 5: the security baseline, read from the options main.ts really hands to BrowserWindow.

const created: { options: Record<string, unknown> }[] = []
const exposed: { key: string; api: unknown }[] = []
const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>()

vi.mock('electron', () => {
  class BrowserWindow {
    webContents = { setWindowOpenHandler: vi.fn(), on: vi.fn() }
    loadURL = vi.fn(async () => {})
    constructor(options: Record<string, unknown>) {
      created.push({ options })
    }
  }
  return {
    BrowserWindow,
    shell: { openExternal: vi.fn() },
    contextBridge: { exposeInMainWorld: (key: string, api: unknown) => exposed.push({ key, api }) },
    ipcRenderer: { invoke: vi.fn(async (...args: unknown[]) => args) },
  }
})

beforeEach(() => {
  created.length = 0
  handlers.clear()
})

describe('main window', () => {
  it('runs the page with context isolation and the sandbox, and without Node.js', async () => {
    const { createMainWindow } = await import('./window.ts')
    createMainWindow('/app/preload.cjs')
    expect(created).toHaveLength(1)
    const prefs = created[0]!.options.webPreferences as Record<string, unknown>
    expect(prefs).toMatchObject({
      preload: '/app/preload.cjs',
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    })
  })

  it('denies new windows and navigation away from app://creamymusic', async () => {
    const { BrowserWindow } = await import('electron')
    const { createMainWindow } = await import('./window.ts')
    const win = createMainWindow('/p') as unknown as InstanceType<typeof BrowserWindow> & {
      webContents: { setWindowOpenHandler: ReturnType<typeof vi.fn>; on: ReturnType<typeof vi.fn> }
      loadURL: ReturnType<typeof vi.fn>
    }
    const open = win.webContents.setWindowOpenHandler.mock.calls[0]![0] as (d: { url: string }) => unknown
    expect(open({ url: 'https://example.com' })).toEqual({ action: 'deny' })
    const nav = win.webContents.on.mock.calls.find((c) => c[0] === 'will-navigate')![1] as (e: { preventDefault(): void }, url: string) => void
    const away = { preventDefault: vi.fn() }
    nav(away, 'https://example.com/')
    expect(away.preventDefault).toHaveBeenCalled()
    const inside = { preventDefault: vi.fn() }
    nav(inside, 'app://creamymusic/index.html')
    expect(inside.preventDefault).not.toHaveBeenCalled()
    expect(win.loadURL).toHaveBeenCalledWith('app://creamymusic/index.html')
  })
})

describe('preload', () => {
  it('exposes one typed bridge and nothing else', async () => {
    await import('./preload.ts')
    expect(exposed.map((e) => e.key)).toEqual(['creamymusicDesktop'])
    const api = exposed[0]!.api as Record<string, Record<string, unknown>>
    expect(Object.keys(api).sort()).toEqual(['llm', 'osc', 'versions'])
    expect(Object.keys(api.osc!)).toEqual(['send'])
    expect(Object.keys(api.llm!).sort()).toEqual(['call', 'complete', 'forgetKey', 'hasKey', 'setKey'])
    // Every function goes to a named channel; ipcRenderer itself never crosses the bridge.
    const send = api.osc!.send as (...a: unknown[]) => Promise<unknown>
    expect(await send({ host: '127.0.0.1', port: 1 }, { address: '/a', args: [] })).toEqual([
      'osc:send', { host: '127.0.0.1', port: 1 }, { address: '/a', args: [] },
    ])
    const complete = api.llm!.complete as (...a: unknown[]) => Promise<unknown[]>
    expect((await complete({}))[0]).toBe('llm:request')
    const call = api.llm!.call as (...a: unknown[]) => Promise<unknown[]>
    expect((await call({}))[0]).toBe('llm:call')
  })
})

describe('ipc', () => {
  it('refuses calls that do not come from the app page', async () => {
    const { registerIpc } = await import('./ipc.ts')
    const ipc = { handle: (c: string, fn: (event: unknown, ...args: unknown[]) => unknown) => handlers.set(c, fn) }
    const llm = { complete: vi.fn(async () => 'ok'), call: vi.fn(async () => ({})), setKey: vi.fn(), hasKey: vi.fn(), forgetKey: vi.fn() }
    const osc = { send: vi.fn(async () => {}) }
    registerIpc(ipc as never, { llm: llm as never, osc: osc as never })
    expect([...handlers.keys()].sort()).toEqual(['llm:call', 'llm:forget-key', 'llm:has-key', 'llm:request', 'llm:set-key', 'osc:send'])
    const request = handlers.get('llm:request')!
    expect(await request({ senderFrame: { url: 'app://creamymusic/index.html' } }, { provider: 'local' })).toBe('ok')
    expect(() => request({ senderFrame: { url: 'https://evil.example/' } }, {})).toThrow(/IPC refused/)
    expect(() => request({ senderFrame: null }, {})).toThrow(/IPC refused/)
    expect(llm.complete).toHaveBeenCalledOnce()
  })
})
