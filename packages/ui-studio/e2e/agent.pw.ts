import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'
import { CSP_DIST } from './build-for-csp.ts'

// B-102: an agent run drives the studio through agent-brain's StudioHost. The model's replies are recorded
// (src/agent/fixtures) and handed out by a stubbed llm.call, so nothing leaves the page's own origin.

type Fixture = { provider: 'openai'; model: string; prompt: string; replies: unknown[] }
const fixture = (name: string): Fixture =>
  JSON.parse(readFileSync(join(import.meta.dirname, '../src/agent/fixtures', name), 'utf8'))

/** Requests to anywhere but the studio's own origin, from page load on. */
function offsite(page: Page, origin: string) {
  const urls: string[] = []
  page.on('request', (r) => {
    const url = r.url()
    if (!url.startsWith(origin) && !url.startsWith('data:') && !url.startsWith('blob:')) urls.push(url)
  })
  return urls
}

async function open(page: Page, code: string) {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
  }, code)
  await reloadStudio(page)
  await expect(page.locator('.cm-content')).toHaveText(code)
}

const editorText = (page: Page) => page.locator('.cm-content').textContent()
const runAgent = (page: Page, f: Fixture) =>
  page.evaluate(({ provider, model, prompt, replies }) => window.__creamDebug!.runAgent!({ provider, model, prompt, replies }), f)

test('a recorded agent run edits the code, the pattern keeps playing and swaps, and the tools answer', async ({ page, baseURL }) => {
  const away = offsite(page, baseURL!)
  await open(page, '"bd hh sd hh"')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples), { timeout: 15_000 }).toBe('ready')
  await page.evaluate(() => window.__creamDebug!.setCps(1))
  await page.getByRole('button', { name: 'Play' }).click()
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.scheduled)).toBeGreaterThan(4)
  await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    w.stopped = 0
    w.sample = setInterval(() => void (window.__creamDebug!.playing || w.stopped++), 10)
  })
  const before = await page.evaluate(() => window.__creamDebug!.scheduled)

  const run = await runAgent(page, fixture('openai-claps.json'))
  expect(run).toMatchObject({ status: 'done', text: 'Done: steps 2 and 4 (n2, n4) now play cp.', steps: 4, requests: 4 })
  expect(run.results.map((r) => [r.name, r.isError])).toEqual([
    ['get_tree', false], ['list_samples', false], ['apply_operation', false], ['apply_operation', false],
  ])
  expect(JSON.parse(run.results[0].content).root.children.map((c: { value: string }) => c.value)).toEqual(['bd', 'hh', 'sd', 'hh'])
  expect(JSON.parse(run.results[1].content).samples.map((s: { name: string }) => s.name)).toContain('cp')
  expect(await editorText(page)).toBe('"bd cp sd cp"')

  // The new pattern is heard without a restart: the worklet gets claps, and playback never stopped.
  await expect.poll(async () => (await page.evaluate(() => window.__creamDebug!.worklet())).played['cp:0'] ?? 0, { timeout: 5000 })
    .toBeGreaterThan(0)
  expect(await page.evaluate(() => window.__creamDebug!.scheduled)).toBeGreaterThan(before)
  const stopped = await page.evaluate(() => {
    const w = window as unknown as { stopped: number; sample: ReturnType<typeof setInterval> }
    clearInterval(w.sample)
    return w.stopped
  })
  expect(stopped).toBe(0)
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  expect(away).toEqual([])
})

test('one undo after the run reverts the agent\'s whole change, and redo brings it back', async ({ page }) => {
  await open(page, '"bd hh sd hh"')
  await page.locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' ')
  await page.keyboard.press('Backspace')
  const run = await runAgent(page, fixture('openai-claps.json'))
  expect(run.status).toBe('done')
  expect(await editorText(page)).toBe('"bd cp sd cp"')
  await page.locator('.cm-content').focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.cm-content')).toHaveText('"bd hh sd hh"')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(page.locator('.cm-content')).toHaveText('"bd cp sd cp"')
})

test('typing during a run is its own undo step: one undo takes away only the agent\'s change (B-107)', async ({ page }) => {
  await open(page, '"bd hh sd hh"')
  const f = fixture('openai-claps.json')
  // The run waits before its second edit, after the first (n2 to cp) has landed.
  await page.evaluate(({ provider, model, prompt, replies }) => {
    const w = window as unknown as { run: Promise<unknown> }
    w.run = window.__creamDebug!.runAgent!({ provider, model, prompt, replies, hold: 2 })
  }, f)
  await expect.poll(() => page.evaluate(() => typeof window.__creamDebug!.releaseAgent)).toBe('function')
  await expect(page.locator('.cm-content')).toHaveText('"bd cp sd hh"')
  await page.locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type(' oh')
  await expect(page.locator('.cm-content')).toHaveText('"bd cp sd hh oh"')
  const run = await page.evaluate(() => {
    window.__creamDebug!.releaseAgent!()
    return (window as unknown as { run: Promise<{ status: string }> }).run
  })
  expect(run.status).toBe('done')
  await expect(page.locator('.cm-content')).toHaveText('"bd cp sd cp oh"')
  await page.locator('.cm-content').focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.cm-content')).toHaveText('"bd hh sd hh oh"')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(page.locator('.cm-content')).toHaveText('"bd hh sd hh"')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(page.locator('.cm-content')).toHaveText('"bd cp sd cp oh"')
})

test('a run started in tab 1 keeps editing tab 1 while tab 2 is shown, and one undo there reverts it (B-135)', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
      active: 't1',
      tabs: [{ id: 't1', name: 'Tab 1', code: '"bd hh sd hh"' }, { id: 't2', name: 'Tab 2', code: '"cp ~ cp ~"' }],
    }))
  })
  await reloadStudio(page)
  const code = page.locator('.cm-content')
  const tab = (name: string) => page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name, exact: true })
  // Tab 2 gets one undo step of its own before the run.
  await tab('Tab 2').click()
  await expect(code).toHaveText('"cp ~ cp ~"')
  await code.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' ')
  await tab('Tab 1').click()
  await expect(code).toHaveText('"bd hh sd hh"')

  const f = fixture('openai-claps.json')
  await page.evaluate(({ provider, model, prompt, replies }) => {
    const w = window as unknown as { run: Promise<unknown> }
    w.run = window.__creamDebug!.runAgent!({ provider, model, prompt, replies, hold: 2 })
  }, f)
  await expect.poll(() => page.evaluate(() => typeof window.__creamDebug!.releaseAgent)).toBe('function')
  await expect(code).toHaveText('"bd cp sd hh"')
  await tab('Tab 2').click()
  await expect(code).toHaveText('"cp ~ cp ~" ')
  const run = await page.evaluate(() => {
    window.__creamDebug!.releaseAgent!()
    return (window as unknown as { run: Promise<{ status: string }> }).run
  })
  expect(run.status).toBe('done')
  // Tab 2 is as it was, its history too: one undo takes away the space, a second has nothing left to undo.
  await expect(code).toHaveText('"cp ~ cp ~" ')
  // Tab 1's new code is stored although it was not shown when the run wrote it.
  await expect.poll(() => page.evaluate(() => Object.values(localStorage).some((v) => v.includes('\\"bd cp sd cp\\"')))).toBe(true)
  await code.focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(code).toHaveText('"cp ~ cp ~"')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(code).toHaveText('"cp ~ cp ~"')

  await tab('Tab 1').click()
  await expect(code).toHaveText('"bd cp sd cp"')
  await code.focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(code).toHaveText('"bd hh sd hh"')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(code).toHaveText('"bd cp sd cp"')
})

test('the play tool plays the tab the run started in, also while another tab is shown (B-141)', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
      active: 't1',
      tabs: [{ id: 't1', name: 'Tab 1', code: '"bd hh sd hh"' }, { id: 't2', name: 'Tab 2', code: '"cp ~ cp ~"' }],
    }))
  })
  await reloadStudio(page)
  const code = page.locator('.cm-content')
  const tab = (name: string) => page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab', { name, exact: true })
  await expect(code).toHaveText('"bd hh sd hh"')

  // The run waits on its first model request; meanwhile Tab 2 is shown. Then the model calls play.
  const f = fixture('openai-play.json')
  await page.evaluate(({ provider, model, prompt, replies }) => {
    const w = window as unknown as { run: Promise<unknown> }
    w.run = window.__creamDebug!.runAgent!({ provider, model, prompt, replies, hold: 0 })
  }, f)
  await expect.poll(() => page.evaluate(() => typeof window.__creamDebug!.releaseAgent)).toBe('function')
  await tab('Tab 2').click()
  await expect(code).toHaveText('"cp ~ cp ~"')
  const run = await page.evaluate(() => {
    window.__creamDebug!.releaseAgent!()
    return (window as unknown as { run: Promise<{ status: string; results: unknown[] }> }).run
  })
  expect(run).toMatchObject({ status: 'done', results: [{ name: 'play', isError: false, content: '{"playing":true}' }] })
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  // Tab 1's pattern plays, not Tab 2's, and Tab 2 is shown as it was.
  expect(await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).toEqual(['0-1/4 bd', '1/4-1/2 hh', '1/2-3/4 sd', '3/4-1 hh'])
  await expect(code).toHaveText('"cp ~ cp ~"')
  await page.getByRole('button', { name: 'Stop' }).click()
  // Play there plays the shown tab.
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(page.getByTestId('transport-status')).toContainText('Playing')
  expect(await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).toEqual(['0-1/4 cp', '1/2-3/4 cp'])
  await page.getByRole('button', { name: 'Stop' }).click()
})

test('opening another song mid-run ends the run at once; reopened, its song has the run\'s edit as one undo step (B-139)', async ({ page }) => {
  await open(page, '"bd hh sd hh"')
  const code = page.locator('.cm-content')
  const song = (name: string) => page.getByRole('tree', { name: 'Projects and songs' }).getByRole('treeitem', { name, exact: true })
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await expect(song('Song 2')).toHaveAttribute('aria-current', 'true')
  const song2 = await code.textContent()
  await song('Song 1').click()
  await expect(code).toHaveText('"bd hh sd hh"')

  // The run waits on its third model request, after the first edit (n2 to cp) has landed, and is never released.
  const f = fixture('openai-claps.json')
  await page.evaluate(({ provider, model, prompt, replies }) => {
    const w = window as unknown as { run: Promise<unknown> }
    w.run = window.__creamDebug!.runAgent!({ provider, model, prompt, replies, hold: 2 })
  }, f)
  await expect.poll(() => page.evaluate(() => typeof window.__creamDebug!.releaseAgent)).toBe('function')
  await expect(code).toHaveText('"bd cp sd hh"')
  await song('Song 2').click()
  await expect(code).toHaveText(song2!)
  const run = await page.evaluate(() => (window as unknown as { run: Promise<{ status: string; error?: string }> }).run)
  expect(run).toMatchObject({ status: 'error', error: 'the song this agent run started in was closed' })

  // Song 2 has no undo step from the run.
  await code.focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(code).toHaveText(song2!)
  // Song 1 keeps the run's edit, stored, and one undo takes it away.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('creamymusic.library.v1') ?? '')).toContain('\\"bd cp sd hh\\"')
  await song('Song 1').click()
  await expect(code).toHaveText('"bd cp sd hh"')
  await code.focus()
  await page.keyboard.press('ControlOrMeta+z')
  await expect(code).toHaveText('"bd hh sd hh"')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(code).toHaveText('"bd hh sd hh"')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(code).toHaveText('"bd cp sd hh"')

  // A new run in Song 1 starts and finishes as usual.
  const again = await runAgent(page, fixture('openai-claps.json'))
  expect(again.status).toBe('done')
})

test('a refused operation leaves the code as it was and the agent gets the error', async ({ page }) => {
  await open(page, '"bd hh sd hh"')
  const run = await runAgent(page, fixture('openai-refused.json'))
  expect(run).toMatchObject({ status: 'done', requests: 2 })
  expect(run.results).toEqual([{
    name: 'apply_operation',
    isError: true,
    content: 'Error: the operation was not applied.\nunknown param "volume" for atom at /param; did you mean "value"?',
  }])
  expect(await editorText(page)).toBe('"bd hh sd hh"')
})

// Provider hosts and key shapes. The platform's provider table (packages/platform/src/web.ts) is where the web
// build sends requests from, so its URLs are in the entry chunk by design; the agent code adds none.
const PROVIDER_URLS = ['api.openai.com', 'api.anthropic.com', 'openai.azure.com', 'localhost:1234', 'localhost:11434']
const KEYS = [/sk-[A-Za-z0-9_-]{16,}/, /sk-ant-/, /AIza[0-9A-Za-z_-]{20,}/, /Bearer [A-Za-z0-9._-]{8,}/, /placeholder-not-a-key/]

test('the build holds no API key, and the agent code and __creamDebug no provider URL', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the build is the same for every browser')
  const chunks = readdirSync(join(CSP_DIST, 'assets')).filter((f) => f.endsWith('.js'))
  const text = Object.fromEntries(chunks.map((f) => [f, readFileSync(join(CSP_DIST, 'assets', f), 'utf8')]))
  for (const [file, js] of Object.entries(text)) {
    for (const key of KEYS) expect(js, `${file} matches ${key}`).not.toMatch(key)
    expect(js, file).not.toContain('chatcmpl-b102') // the recorded replies stay out of the bundle
  }
  const agent = Object.entries(text).filter(([, js]) => js.includes('apply_operation'))
  expect(agent.length).toBeGreaterThan(0)
  for (const [file, js] of agent) for (const url of PROVIDER_URLS) expect(js, `${file} holds ${url}`).not.toContain(url)

  await open(page, '"bd hh sd hh"')
  const debug = await page.evaluate(() => {
    const d = window.__creamDebug as unknown as Record<string, unknown>
    return Object.keys(d).map((k) => {
      const v = d[k]
      return `${k}=${typeof v === 'function' ? v.toString() : JSON.stringify(v)}`
    }).join('\n')
  })
  expect(debug).toContain('runAgent=')
  for (const url of PROVIDER_URLS) expect(debug).not.toContain(url)
  for (const key of KEYS) expect(debug).not.toMatch(key)
})
