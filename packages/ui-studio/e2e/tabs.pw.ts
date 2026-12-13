import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-018: editor tabs that survive a reload, each with its own undo history.

const INITIAL = '"bd hh sd hh"'
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Code tabs' })
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })
const editor = (page: Page) => page.locator('.cm-content')
// B-218: an empty tab shows a placeholder, which is not code, so its text is left out.
const text = (page: Page) =>
  editor(page).evaluate((el) => {
    const hint = el.querySelector('.cm-placeholder') as HTMLElement | null
    const all = (el as HTMLElement).innerText
    return (hint ? all.replace(hint.innerText, '') : all).replace(/\n$/, '')
  })

async function replaceCode(page: Page, code: string) {
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
}

async function fresh(page: Page) {
  await openStudio(page)
  await page.evaluate(() => localStorage.clear())
  await reloadStudio(page)
  await expect(tab(page, 'Tab 1')).toHaveAttribute('aria-selected', 'true')
}

test('three tabs come back after a reload with names, code and the active tab', async ({ page }) => {
  await fresh(page)
  await replaceCode(page, '"bd sd"')
  await page.getByRole('button', { name: 'New tab' }).click()
  await expect(tab(page, 'Tab 2')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('')
  await replaceCode(page, '"c2 e2"')
  await page.getByRole('button', { name: 'New tab' }).click()
  await replaceCode(page, '"hh*4"')

  // Double-click and Enter commits.
  await tab(page, 'Tab 2').dblclick()
  const field = page.getByRole('textbox', { name: 'Tab name' })
  await field.fill('Bass')
  await field.press('Enter')
  await expect(tab(page, 'Bass')).toBeFocused()
  // Double-click and Escape cancels.
  await tab(page, 'Tab 3').dblclick()
  await page.getByRole('textbox', { name: 'Tab name' }).fill('Nope')
  await page.getByRole('textbox', { name: 'Tab name' }).press('Escape')
  await expect(tab(page, 'Tab 3')).toBeVisible()
  await expect(tablist(page).getByRole('tab', { name: 'Nope' })).toHaveCount(0)

  await tab(page, 'Bass').click()
  await reloadStudio(page)

  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Bass', 'Tab 3'])
  await expect(tab(page, 'Bass')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"c2 e2"')
  await tab(page, 'Tab 1').click()
  await expect.poll(() => text(page)).toBe('"bd sd"')
  await tab(page, 'Tab 3').click()
  await expect.poll(() => text(page)).toBe('"hh*4"')
})

test('each tab has its own undo history, 100 steps deep', async ({ page }) => {
  // CodeMirror joins edits made within 500 ms into one undo step; the fake clock spaces them out.
  await page.clock.install()
  await fresh(page)
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  for (let i = 0; i < 100; i++) {
    await page.keyboard.type(String(i % 10))
    await page.clock.fastForward(1000)
  }
  const digits = Array.from({ length: 100 }, (_, i) => String(i % 10)).join('')
  await expect.poll(() => text(page)).toBe(INITIAL + digits)

  // Tab B: its own edits and undos leave tab A alone.
  await page.getByRole('button', { name: 'New tab' }).click()
  await editor(page).click()
  await page.keyboard.type('"c3"')
  await page.clock.fastForward(1000)
  for (let i = 0; i < 5; i++) await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => text(page)).toBe('')
  await tab(page, 'Tab 1').click()
  await expect.poll(() => text(page)).toBe(INITIAL + digits)

  await editor(page).click()
  // The page records the text after every change, so all 101 steps are checked in one round trip instead of
  // one each: under machine load those round trips alone took half the test's budget (B-100). A press that
  // undid nothing or two steps would break the exact sequence; the 101st press must change nothing.
  await editor(page).evaluate((el) => {
    const seen: string[] = []
    ;(window as unknown as { __undoTexts: string[] }).__undoTexts = seen
    new MutationObserver(() => {
      const t = (el as HTMLElement).innerText.replace(/\n$/, '')
      if (seen[seen.length - 1] !== t) seen.push(t)
    }).observe(el, { childList: true, subtree: true, characterData: true })
  })
  for (let k = 1; k <= 101; k++) await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => text(page)).toBe(INITIAL)
  const seen = await page.evaluate(() => (window as unknown as { __undoTexts: string[] }).__undoTexts)
  expect(seen).toEqual(Array.from({ length: 100 }, (_, i) => INITIAL + digits.slice(0, 99 - i)))

  // And tab B's text is untouched by all that.
  await tab(page, 'Tab 2').click()
  await expect.poll(() => text(page)).toBe('')
})

test('an agent edit is one transaction that one undo reverts exactly', async ({ page }) => {
  await fresh(page)
  await replaceCode(page, '"bd [hh hh] sd"')
  // Straight after typing, so the agent's edit must not join the typing's undo step.
  await page.evaluate(() => window.__creamDebug!.agentEdit!('note "c3 e3 g3"\n  .slow(2)'))
  await expect.poll(() => text(page)).toBe('note "c3 e3 g3"\n  .slow(2)')
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => text(page)).toBe('"bd [hh hh] sd"')
})

test('the tab strip works from the keyboard', async ({ page }) => {
  await fresh(page)
  await page.getByRole('button', { name: 'New tab' }).click()
  await page.getByRole('button', { name: 'New tab' }).click()
  await tab(page, 'Tab 1').click()

  // Tab from the Stop button passes the transport status (B-182), the tempo field and knob (B-109), then lands on
  // the active tab, the only tab in the tab order.
  await page.getByRole('button', { name: 'Stop' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByTestId('transport-status')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('spinbutton', { name: 'BPM' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('slider', { name: 'Tempo' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(tab(page, 'Tab 1')).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'Tab 2')).toBeFocused()
  await expect(tab(page, 'Tab 2')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('End')
  await expect(tab(page, 'Tab 3')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'Tab 1')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(tab(page, 'Tab 3')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Home')
  await expect(tab(page, 'Tab 1')).toHaveAttribute('aria-selected', 'true')

  // F2 renames from the keyboard.
  await page.keyboard.press('F2')
  await page.keyboard.type('Drums')
  await page.keyboard.press('Enter')
  await expect(tab(page, 'Drums')).toBeFocused()
  await expect(tablist(page).getByRole('tab', { selected: true })).toHaveText('Drums')
})

// B-073: closing, reopening and reordering tabs.

const seed = (page: Page, active: string, names: string[]) =>
  page.evaluate(
    ([active, names]) => {
      localStorage.clear()
      localStorage.setItem(
        'creamymusic.tabs.v1',
        JSON.stringify({ active, tabs: (names as string[]).map((name, i) => ({ id: `t${i + 1}`, name, code: `"${name}"` })) }),
      )
    },
    [active, names] as const,
  )

async function seeded(page: Page, active: string, names: string[]) {
  await openStudio(page)
  await seed(page, active, names)
  await reloadStudio(page)
  await expect(tablist(page).getByRole('tab')).toHaveText(names)
}

const close = (page: Page, name: string) => page.getByRole('button', { name: `Close ${name}`, exact: true })
// B-075: the tabs are stored in the open song of the library.
const stored = (page: Page) =>
  page.evaluate(() => {
    const lib = JSON.parse(localStorage.getItem('creamymusic.library.v1') ?? 'null')
    return lib?.projects.flatMap((p: { songs: { id: string }[] }) => p.songs).find((s: { id: string }) => s.id === lib.active)?.tabs
  })

test('closing the active tab activates its right neighbour, or the left one when it was last', async ({ page }) => {
  await seeded(page, 't2', ['A', 'B', 'C', 'D'])
  await close(page, 'B').click()
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'C', 'D'])
  await expect(tab(page, 'C')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"C"')

  await tab(page, 'D').click()
  await close(page, 'D').click()
  await expect(tab(page, 'C')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"C"')

  // Closing a tab that is not active leaves the active one alone; Delete closes the focused tab.
  await close(page, 'A').click()
  await expect(tablist(page).getByRole('tab')).toHaveText(['C'])
  await expect(tab(page, 'C')).toHaveAttribute('aria-selected', 'true')
  await expect(close(page, 'C')).toBeDisabled()
  await tab(page, 'C').focus()
  await page.keyboard.press('Delete')
  await expect(tablist(page).getByRole('tab')).toHaveText(['C'])

  await page.getByRole('button', { name: 'New tab' }).click()
  await expect(close(page, 'C')).toBeEnabled()
  await tab(page, 'C').click()
  await page.keyboard.press('Delete')
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1'])
  await expect(tab(page, 'Tab 1')).toBeFocused()

  await reloadStudio(page)
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1'])
})

test('a closed tab comes back at its place with its code and its undo history', async ({ page }) => {
  await page.clock.install()
  await seeded(page, 't1', ['A', 'B', 'C'])
  await tab(page, 'B').click()
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' one')
  await page.clock.fastForward(1000)
  await page.keyboard.type(' two')
  await page.clock.fastForward(1000)
  await expect.poll(() => text(page)).toBe('"B" one two')

  await close(page, 'B').click()
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'C'])
  const undo = page.getByRole('button', { name: 'Undo close' })
  await expect(undo).toBeVisible()
  await expect(page.locator('[role="status"]:not([data-testid="transport-status"])')).toHaveText('Closed B')
  // Still there 10 s later.
  await page.clock.fastForward(10_000)
  await expect(undo).toBeVisible()
  await undo.click()
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'B', 'C'])
  await expect(tab(page, 'B')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"B" one two')
  await expect(undo).toBeHidden()

  // The shortcut does the same, and undo then reverts the last edit made before the close.
  await close(page, 'B').click()
  await tab(page, 'A').click()
  await page.keyboard.press('ControlOrMeta+Shift+T')
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'B', 'C'])
  await expect(tab(page, 'B')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"B" one two')
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => text(page)).toBe('"B" one')
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => text(page)).toBe('"B"')

  // Several closes reopen in reverse order, each at its own place.
  await close(page, 'A').click()
  await close(page, 'C').click()
  await page.keyboard.press('ControlOrMeta+Shift+T')
  await expect(tablist(page).getByRole('tab')).toHaveText(['B', 'C'])
  await page.keyboard.press('ControlOrMeta+Shift+T')
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'B', 'C'])
  await expect(tab(page, 'A')).toHaveAttribute('aria-selected', 'true')
})

test('tabs reorder by drag and drop, and the order survives a reload', async ({ page }) => {
  await seeded(page, 't2', ['A', 'B', 'C'])
  // Dropped past the middle of the tab it lands on, the dragged tab goes beyond it; short of the middle, before it.
  await tab(page, 'A').dragTo(close(page, 'C'))
  await expect(tablist(page).getByRole('tab')).toHaveText(['B', 'C', 'A'])
  await tab(page, 'C').dragTo(tab(page, 'B'), { targetPosition: { x: 2, y: 5 } })
  await expect(tablist(page).getByRole('tab')).toHaveText(['C', 'B', 'A'])
  await tab(page, 'A').dragTo(tab(page, 'C'), { targetPosition: { x: 2, y: 5 } })
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'C', 'B'])
  // A drag short of the next tab's middle changes nothing.
  await tab(page, 'A').dragTo(tab(page, 'C'), { targetPosition: { x: 2, y: 5 } })
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'C', 'B'])
  await tab(page, 'A').dragTo(close(page, 'B'))
  await tab(page, 'C').dragTo(close(page, 'A'))
  await expect(tablist(page).getByRole('tab')).toHaveText(['B', 'A', 'C'])
  await tab(page, 'C').dragTo(tab(page, 'B'), { targetPosition: { x: 2, y: 5 } })
  await tab(page, 'A').dragTo(close(page, 'B'))
  await expect(tablist(page).getByRole('tab')).toHaveText(['C', 'B', 'A'])
  await tab(page, 'B').click()

  await reloadStudio(page)
  await expect(tablist(page).getByRole('tab')).toHaveText(['C', 'B', 'A'])
  await expect(tab(page, 'B')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"B"')
  expect(await stored(page)).toEqual({
    active: 't2',
    tabs: [
      { id: 't3', name: 'C', code: '"C"' },
      { id: 't2', name: 'B', code: '"B"' },
      { id: 't1', name: 'A', code: '"A"' },
    ],
  })
})

test('Alt+Shift+Arrow moves the focused tab, and the order, names and active tab survive a reload', async ({ page }) => {
  await seeded(page, 't1', ['A', 'B', 'C'])
  await tab(page, 'A').focus()
  await page.keyboard.press('Alt+Shift+ArrowRight')
  await expect(tablist(page).getByRole('tab')).toHaveText(['B', 'A', 'C'])
  await expect(tab(page, 'A')).toBeFocused()
  await expect(page.locator('[role="status"]:not([data-testid="transport-status"])')).toHaveText('A moved to position 2 of 3')
  await page.keyboard.press('Alt+Shift+ArrowRight')
  await page.keyboard.press('Alt+Shift+ArrowRight')
  await expect(tablist(page).getByRole('tab')).toHaveText(['B', 'C', 'A'])
  await expect(tab(page, 'A')).toBeFocused()
  await expect(tab(page, 'A')).toHaveAttribute('aria-selected', 'true')
  // Plain arrows still move the focus, from the new place.
  await page.keyboard.press('ArrowLeft')
  await expect(tab(page, 'C')).toBeFocused()
  await page.keyboard.press('Alt+Shift+ArrowLeft')
  await page.keyboard.press('Alt+Shift+ArrowLeft')
  await expect(tablist(page).getByRole('tab')).toHaveText(['C', 'B', 'A'])
  await page.keyboard.press('F2')
  await page.keyboard.type('Drums')
  await page.keyboard.press('Enter')

  await reloadStudio(page)
  await expect(tablist(page).getByRole('tab')).toHaveText(['Drums', 'B', 'A'])
  await expect(tab(page, 'Drums')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"C"')
})

test('closing a tab that is not playing does not stop playback', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem(
      'creamymusic.tabs.v1',
      JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Beat', code: '"bd hh sd hh"' }, { id: 't2', name: 'Idle', code: '"c3"' }] }),
    )
  })
  await reloadStudio(page)
  await editor(page).click()
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  const scheduled = await page.evaluate(() => window.__creamDebug!.scheduled)
  await close(page, 'Idle').click()
  await expect(tablist(page).getByRole('tab')).toHaveText(['Beat'])
  expect(await page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
  // And it keeps scheduling events.
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.scheduled)).toBeGreaterThan(scheduled)
  expect(await page.evaluate(() => window.__creamDebug!.playing)).toBe(true)
})

// B-088: browsers keep Ctrl/Cmd+Shift+T for themselves, so Alt+Shift+R reopens too, and tabs drag by touch.

test('Alt+Shift+R reopens the last closed tab, also from inside the editor', async ({ page }) => {
  await seeded(page, 't1', ['A', 'B', 'C'])
  await close(page, 'B').click()
  await expect(page.getByRole('button', { name: 'Undo close' })).toHaveAttribute(
    'title',
    'Alt+Shift+R, or Option+Shift+R on macOS; Ctrl/Cmd+Shift+T where the browser passes it on',
  )
  await close(page, 'C').click()
  await editor(page).click()
  await page.keyboard.press('Alt+Shift+R')
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'C'])
  await expect(tab(page, 'C')).toHaveAttribute('aria-selected', 'true')
  // The key typed nothing into the editor it was pressed in (Option+Shift+R types a character on macOS).
  await tab(page, 'A').click()
  await expect.poll(() => text(page)).toBe('"A"')
  await tab(page, 'A').focus()
  await page.keyboard.press('Alt+Shift+R')
  await expect(tablist(page).getByRole('tab')).toHaveText(['A', 'B', 'C'])
  await expect(tab(page, 'B')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"B"')
})

test.describe('by touch', () => {
  // A short window, so the code canvas scrolls: a finger that pans it would cancel the drag. 320 px since the
  // tempo knob lost its own caption and value (B-215) and the transport row got shorter; 280 px since the Play row
  // moved up to the canvas header (B-214); 276 px since the top bar and status bar took the app framework's sizes
  // and the canvas grew by 4 px (B-079); 216 px since the studio took the template's shell, whose canvas sits in its
  // own padded view (B-249).
  test.use({ hasTouch: true, viewport: { width: 900, height: 216 } })
  test.skip(({ browserName }) => browserName === 'firefox', 'Playwright has no touch in Firefox')

  const centre = async (page: Page, name: string, closer = false) => {
    const b = (await (closer ? close(page, name) : tab(page, name)).boundingBox())!
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
  }

  test('a tab drags by touch without scrolling the page', async ({ page, browserName }) => {
    await seeded(page, 't1', ['A', 'B', 'C'])
    // The window does not scroll; the code canvas's panel body does, so both are checked.
    const scrolled = () =>
      tablist(page).evaluate((el) => {
        const body = el.closest('.cm-panel-body')!
        return { window: window.scrollY, panel: body.scrollTop }
      })
    // The sample bank's note above the strip wraps on several lines in this narrow window; once it is gone, the
    // strip stops moving.
    await expect(page.getByTestId('transport-status')).not.toContainText('Loading samples')
    // The strip in the middle of the canvas, which can still scroll back up.
    await tablist(page).evaluate((el) => el.parentElement!.scrollIntoView({ block: 'center' }))
    const strip = tablist(page).locator('..')
    await expect(strip).toHaveCSS('touch-action', 'none')
    const from = await centre(page, 'A')
    const to = await centre(page, 'C', true)
    const before = await scrolled()
    expect(before.panel).toBeGreaterThan(30)
    // Down first, as a finger that pans the canvas would, then along the strip past C's middle.
    const path = [from, { x: from.x, y: from.y + 40 }, { x: from.x + 30, y: from.y + 40 }, to]

    if (browserName === 'chromium') {
      // A real touch, through the DevTools protocol: the browser itself decides whether the finger pans.
      const cdp = await page.context().newCDPSession(page)
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] })
      await touch('touchStart', from)
      for (let i = 1; i < path.length; i++) {
        for (let s = 1; s <= 8; s++) {
          const a = path[i - 1]
          const b = path[i]
          await touch('touchMove', { x: a.x + ((b.x - a.x) * s) / 8, y: a.y + ((b.y - a.y) * s) / 8 })
        }
      }
      await touch('touchEnd')
    } else {
      // Playwright's WebKit can only tap, so the touch pointer events are dispatched; the touch-action above
      // is what keeps the browser from panning.
      await page.evaluate((path) => {
        const fire = (type: string, p: { x: number; y: number }) =>
          (document.elementFromPoint(p.x, p.y) ?? document.body).dispatchEvent(
            new PointerEvent(type, { bubbles: true, pointerId: 2, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, clientX: p.x, clientY: p.y }),
          )
        fire('pointerdown', path[0])
        for (const p of path.slice(1)) fire('pointermove', p)
        fire('pointerup', path[path.length - 1])
      }, path)
    }

    await expect(tablist(page).getByRole('tab')).toHaveText(['B', 'C', 'A'])
    await expect(page.locator('[role="status"]:not([data-testid="transport-status"])')).toHaveText('A moved to position 3 of 3')
    expect(await scrolled()).toEqual(before)
  })
})
