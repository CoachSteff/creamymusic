import { expect, test, type Page } from '@playwright/test'

// B-018: editor tabs that survive a reload, each with its own undo history.

const INITIAL = '"bd hh sd hh"'
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Code tabs' })
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })
const editor = (page: Page) => page.locator('.cm-content')
const text = (page: Page) => editor(page).evaluate((el) => (el as HTMLElement).innerText.replace(/\n$/, ''))

async function replaceCode(page: Page, code: string) {
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(code)
}

async function fresh(page: Page) {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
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
  await page.reload()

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
  for (let k = 1; k <= 100; k++) {
    await page.keyboard.press('ControlOrMeta+z')
    expect(await text(page)).toBe(INITIAL + digits.slice(0, 100 - k))
  }
  await page.keyboard.press('ControlOrMeta+z')
  expect(await text(page)).toBe(INITIAL)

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

  // Tab from the Stop button lands on the active tab, the only tab in the tab order.
  await page.getByRole('button', { name: 'Stop' }).focus()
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
