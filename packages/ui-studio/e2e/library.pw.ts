import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-075: the library column of projects and songs.

const tree = (page: Page) => page.getByRole('tree', { name: 'Projects and songs' })
const item = (page: Page, name: string) => tree(page).getByRole('treeitem', { name, exact: true })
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
const playing = (page: Page) => page.evaluate(() => window.__creamDebug!.playing)
const scheduled = (page: Page) => page.evaluate(() => window.__creamDebug!.scheduled)
const cps = (page: Page) => page.evaluate(() => window.__creamDebug!.cps)
const library = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('creamymusic.library.v1') ?? 'null'))

// Every test has a new browser context, so its storage starts empty: one load is enough (B-225).
async function fresh(page: Page) {
  await openStudio(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await expect(item(page, 'Song 1')).toHaveAttribute('aria-current', 'true')
}

/** Renames Song 1 to the first name and adds a song for each other name, in order. */
async function songs(page: Page, names: string[]) {
  await item(page, 'Song 1').focus()
  await renameFocused(page, names[0])
  for (const name of names.slice(1)) {
    await page.getByRole('button', { name: 'New song in My project' }).click()
    await renameFocused(page, name)
  }
}

async function renameFocused(page: Page, name: string) {
  await page.keyboard.press('F2')
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(name)
  await page.keyboard.press('Enter')
}

test('1. projects and songs are created, renamed and deleted, and a delete can be undone until the next action', async ({ page }) => {
  await fresh(page)
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1'])

  await page.getByRole('button', { name: 'New song in My project' }).click()
  await expect(item(page, 'Song 2')).toHaveAttribute('aria-current', 'true')
  await expect(item(page, 'Song 2')).toBeFocused()
  await renameFocused(page, 'Verse')
  await expect(item(page, 'Verse')).toBeFocused()

  await page.getByRole('button', { name: 'New project' }).click()
  await expect(item(page, 'Song 1').last()).toHaveAttribute('aria-current', 'true')
  await item(page, 'Project 1').click()
  await page.getByRole('button', { name: 'Rename Project 1' }).click()
  await page.getByRole('textbox', { name: 'Project name' }).fill('Album')
  await page.getByRole('textbox', { name: 'Project name' }).press('Enter')
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1', 'Verse', '▾Album', 'Song 1'])

  // Delete, then undo: the song comes back where it was.
  await item(page, 'Verse').click()
  await page.getByRole('button', { name: 'Delete Verse' }).click()
  await expect(item(page, 'Verse')).toHaveCount(0)
  await expect(page.getByRole('status').filter({ hasText: 'Deleted Verse' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo delete' }).click()
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1', 'Verse', '▾Album', 'Song 1'])
  await expect(item(page, 'Verse')).toHaveAttribute('aria-current', 'true')

  // Delete from the keyboard, then another action: the undo is gone and so is the song.
  await item(page, 'Verse').focus()
  await page.keyboard.press('Delete')
  await expect(page.getByRole('button', { name: 'Undo delete' })).toBeVisible()
  await item(page, 'My project').click()
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await expect(page.getByRole('button', { name: 'Undo delete' })).toHaveCount(0)
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1', 'Song 2', '▾Album', 'Song 1'])

  // Deleting a project takes its songs.
  await item(page, 'Album').click()
  await page.getByRole('button', { name: 'Delete Album' }).click()
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1', 'Song 2'])

  // The column stays open after a reload (its state is in the layout).
  await reloadStudio(page)
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1', 'Song 2'])
})

// B-225: test 2 was one 30 s walk that a loaded firefox pushed past its timeout; its two halves are 2 and 2b.
test('2. switching songs A, B, C, A finds each one\'s code, tabs and tempo as left, and a reload keeps them', async ({ page }) => {
  await fresh(page)
  await songs(page, ['A', 'B', 'C'])

  type Want = { tabs: string[]; active: string; code: string; cps: number }
  const want: Record<string, Want> = {}
  const fill = async (s: string, n: number, tempo: number) => {
    await item(page, s).click()
    // Song n gets n tabs; its last tab holds the code.
    for (let i = 1; i < n; i++) await page.getByRole('button', { name: 'New tab' }).click()
    const code = `"${s.toLowerCase()}d hh"`
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(code)
    await expect.poll(() => text(page)).toBe(code)
    await page.evaluate((c) => window.__creamDebug!.setCps(c), tempo)
    want[s] = { tabs: Array.from({ length: n }, (_, i) => `Tab ${i + 1}`), active: `Tab ${n}`, code, cps: tempo }
  }
  await fill('A', 1, 0.5)
  await fill('B', 2, 0.75)
  await fill('C', 3, 1.25)

  for (const s of ['A', 'B', 'C', 'A']) {
    await item(page, s).click()
    await expect(item(page, s)).toHaveAttribute('aria-current', 'true')
    await expect(tablist(page).getByRole('tab')).toHaveText(want[s].tabs)
    await expect(tab(page, want[s].active)).toHaveAttribute('aria-selected', 'true')
    await expect.poll(() => text(page)).toBe(want[s].code)
    expect(await cps(page)).toBe(want[s].cps)
  }

  // Code, tabs and tempo also survive a reload (undo histories live in memory only).
  await item(page, 'B').click()
  await expect.poll(() => text(page)).toBe(want.B.code)
  await reloadStudio(page)
  await expect(item(page, 'B')).toHaveAttribute('aria-current', 'true')
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 2'])
  await expect.poll(() => text(page)).toBe('"bd hh"')
  expect(await cps(page)).toBe(0.75)
})

test('2b. switching songs A, B, C finds each one\'s undo and redo history as left', async ({ page }) => {
  // CodeMirror joins edits made within 500 ms into one undo step; the fake clock spaces them out.
  await page.clock.install()
  await fresh(page)
  await songs(page, ['A', 'B', 'C'])
  const code: Record<string, string> = {}
  for (const s of ['A', 'B', 'C']) {
    // Three typed undo steps in each song.
    await item(page, s).click()
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.press('Backspace')
    await page.clock.fastForward(1000)
    for (const piece of [`"${s.toLowerCase()}d`, ' hh', '"']) {
      await page.keyboard.type(piece)
      await page.clock.fastForward(1000)
    }
    code[s] = `"${s.toLowerCase()}d hh"`
    await expect.poll(() => text(page)).toBe(code[s])
  }

  // Each song's undo history came back with it: one undo per typed step, in order. Undoing in one song
  // leaves the next one as it was.
  for (const s of ['A', 'C', 'B']) {
    await item(page, s).click()
    await expect.poll(() => text(page)).toBe(code[s])
    await editor(page).click()
    const low = s.toLowerCase()
    for (const expected of [`"${low}d hh`, `"${low}d`, '']) {
      await page.keyboard.press('ControlOrMeta+z')
      await expect.poll(() => text(page)).toBe(expected)
    }
  }
  // Redo is kept per song as well.
  await item(page, 'A').click()
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(() => text(page)).toBe('"ad')
  await item(page, 'B').click()
  await editor(page).click()
  for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect.poll(() => text(page)).toBe('"bd hh"')
})

test('3. Projects opens and closes the pane, its width resizes, and both survive a reload; Ctrl/Cmd+B folds the sidebar (B-249)', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => localStorage.clear())
  await reloadStudio(page)
  // A new session shows the song, the Projects pane closed (docs/design.md, "Notebook is the default").
  const projects = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' })
  await expect(projects).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('panel-library')).toHaveCount(0)

  await projects.click()
  await expect(page.getByTestId('panel-library')).toBeVisible()
  await expect(projects).toHaveAttribute('aria-expanded', 'true')
  const sep = page.getByRole('separator', { name: 'Resize library' })
  await expect(sep).toHaveAttribute('aria-valuenow', '240')
  await sep.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  await expect(sep).toHaveAttribute('aria-valuenow', '320')
  await page.keyboard.press('ArrowLeft')
  await expect(sep).toHaveAttribute('aria-valuenow', '304')
  expect(Math.round((await page.getByTestId('panel-library').boundingBox())!.width)).toBe(304)

  await reloadStudio(page)
  await expect(page.getByTestId('panel-library')).toBeVisible()
  expect(Math.round((await page.getByTestId('panel-library').boundingBox())!.width)).toBe(304)

  // The shortcut folds the sidebar, from inside the code editor too, and the fold survives a reload.
  const shell = page.locator('.shell')
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+b')
  await expect(shell).toHaveAttribute('data-sidebar', 'rail')
  await reloadStudio(page)
  await expect(shell).toHaveAttribute('data-sidebar', 'rail')
  await page.keyboard.press('ControlOrMeta+b')
  await expect(shell).not.toHaveAttribute('data-sidebar', 'rail')
  await page.getByRole('button', { name: 'Close projects' }).click()
  await expect(page.getByTestId('panel-library')).toHaveCount(0)
  await projects.click()
  expect(Math.round((await page.getByTestId('panel-library').boundingBox())!.width)).toBe(304)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('creamymusic.layout.v2')!))).toMatchObject({ library: true, projects: true, sizes: { library: 304 } })
})

test('4. arrow keys move through the list and Enter opens a song', async ({ page }) => {
  await fresh(page)
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  // Now: My project, Song 1, Song 2, Project 1, Song 1 (open).
  const items = tree(page).getByRole('treeitem')
  await items.nth(0).click()
  await expect(items.nth(0)).toBeFocused()
  await expect(items.nth(0)).toHaveAttribute('tabindex', '0')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Song 2')).toBeFocused()
  await expect(item(page, 'Song 2')).toHaveAttribute('tabindex', '0')
  await page.keyboard.press('Enter')
  await expect(item(page, 'Song 2')).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('End')
  await expect(items.nth(4)).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(item(page, 'Project 1')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(item(page, 'Project 1')).toHaveAttribute('aria-expanded', 'false')
  await expect(items).toHaveCount(4)
  await page.keyboard.press('ArrowRight')
  await expect(items).toHaveCount(5)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press(' ')
  await expect(items.nth(4)).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Home')
  await expect(item(page, 'My project')).toBeFocused()
  // Tab leaves the tree from the one focusable item, and Shift+Tab comes back to it.
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(item(page, 'My project')).toBeFocused()
})

test('5. tabs stored by an older version land in a default project on first load', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem(
      'creamymusic.tabs.v1',
      JSON.stringify({ active: 't2', tabs: [{ id: 't1', name: 'Drums', code: '"bd sd"' }, { id: 't2', name: 'Bass', code: '"c2 e2"' }] }),
    )
  })
  await reloadStudio(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1'])
  await expect(item(page, 'Song 1')).toHaveAttribute('aria-current', 'true')
  await expect(tablist(page).getByRole('tab')).toHaveText(['Drums', 'Bass'])
  await expect(tab(page, 'Bass')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"c2 e2"')
  // The first change writes the library under its own key.
  await tab(page, 'Drums').click()
  const lib = await library(page)
  expect(lib.projects[0].songs[0].tabs).toEqual({
    active: 't1',
    tabs: [{ id: 't1', name: 'Drums', code: '"bd sd"' }, { id: 't2', name: 'Bass', code: '"c2 e2"' }],
  })
})

test('6. switching songs while playing stops the transport, and nothing is scheduled after the switch', async ({ page }) => {
  await fresh(page)
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await item(page, 'Song 1').click()
  await editor(page).click()
  await page.keyboard.press('Control+Enter')
  await expect.poll(() => playing(page)).toBe(true)
  await expect.poll(() => scheduled(page)).toBeGreaterThan(0)

  await item(page, 'Song 2').click()
  expect(await playing(page)).toBe(false)
  await expect(page.getByTestId('transport-status')).toContainText('Stopped')
  const at = await scheduled(page)
  // The scheduler ticks every 25 ms with 100 ms lookahead; 600 ms covers many ticks.
  await page.waitForTimeout(600)
  expect(await scheduled(page)).toBe(at)
  expect(await playing(page)).toBe(false)
})

test('6b. a corrupt library falls back to a default project', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('creamymusic.library.v1', '{"projects": [nope')
  })
  await reloadStudio(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await expect(tree(page).getByRole('treeitem')).toHaveText(['▾My project', 'Song 1'])
  await expect.poll(() => text(page)).toBe('"bd hh sd hh"')
})

test('6c. typing in a song opened for the second time is stored, and survives a reload (B-139)', async ({ page }) => {
  await fresh(page)
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await item(page, 'Song 1').click()
  await expect.poll(() => text(page)).toBe('"bd hh sd hh"')
  await item(page, 'Song 2').click()
  await item(page, 'Song 1').click()
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type(' ')
  await expect.poll(async () => (await library(page)).projects[0].songs[0].tabs.tabs[0].code).toBe('"bd hh sd hh" ')
  await reloadStudio(page)
  await expect.poll(() => text(page)).toBe('"bd hh sd hh" ')
})

test('7. Ctrl/Cmd+Shift+T reopens the last tab closed in the open song, not in another (B-112)', async ({ page }) => {
  await fresh(page)
  await item(page, 'Song 1').focus()
  await renameFocused(page, 'A')
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await renameFocused(page, 'B')
  const close = (name: string) => page.getByRole('button', { name: `Close ${name}`, exact: true }).click()
  const reopen = async () => {
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+Shift+T')
  }
  // Each song gets Tab 1..3, so both songs use the same tab ids; Tab n holds "<song>n".
  for (const s of ['A', 'B']) {
    await item(page, s).click()
    await expect(item(page, s)).toHaveAttribute('aria-current', 'true')
    for (const n of [2, 3]) {
      await page.getByRole('button', { name: 'New tab' }).click()
      await editor(page).click()
      await page.keyboard.type(`"${s.toLowerCase()}${n}"`)
    }
  }

  await item(page, 'A').click()
  await close('Tab 2')
  await item(page, 'B').click()
  await close('Tab 2')
  await close('Tab 3')
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1'])

  await item(page, 'A').click()
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 3'])
  await reopen()
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 2', 'Tab 3'])
  await expect(tab(page, 'Tab 2')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"a2"')
  // A has nothing more to reopen; B's closed tabs stay B's.
  await reopen()
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 2', 'Tab 3'])

  await item(page, 'B').click()
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1'])
  await reopen()
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 3'])
  await expect(tab(page, 'Tab 3')).toHaveAttribute('aria-selected', 'true')
  await expect.poll(() => text(page)).toBe('"b3"')
  await reopen()
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 2', 'Tab 3'])
  await expect.poll(() => text(page)).toBe('"b2"')
})

// B-113: songs reorder and move between projects.
const order = (page: Page) => tree(page).getByRole('treeitem')
// The announcement, without the Undo button that sits in the same live region.
const status = (page: Page) => page.locator('.cm-library-notice[role="status"] > span')

async function drag(page: Page, from: string, to: string, half: 'top' | 'bottom') {
  const a = (await item(page, from).boundingBox())!
  const b = (await item(page, to).boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 10, { steps: 3 })
  const y = half === 'top' ? b.y + b.height * 0.25 : b.y + b.height * 0.75
  await page.mouse.move(b.x + b.width / 2, y, { steps: 5 })
  await expect(item(page, to)).toHaveClass(half === 'top' ? /cm-drop-before/ : /cm-drop-after/)
  await page.mouse.up()
}

test('8. songs reorder by Alt+Shift+Up/Down and by drag, announced, and the order survives a reload (B-113)', async ({ page }) => {
  await fresh(page)
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'New song in My project' }).click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', 'Song 3'])

  // Song 3 is open and focused: up twice to the top, then once more does nothing.
  await expect(item(page, 'Song 3')).toBeFocused()
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 3', 'Song 2'])
  await expect(status(page)).toHaveText('Moved Song 3, 2 of 3 in My project')
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await expect(order(page)).toHaveText(['▾My project', 'Song 3', 'Song 1', 'Song 2'])
  await expect(status(page)).toHaveText('Moved Song 3, 1 of 3 in My project')
  await expect(item(page, 'Song 3')).toBeFocused()
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-posinset', '1')
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-current', 'true')
  // A song that is not open moves too, and stays not open.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Alt+Shift+ArrowDown')
  await expect(order(page)).toHaveText(['▾My project', 'Song 3', 'Song 2', 'Song 1'])
  await expect(item(page, 'Song 1')).toBeFocused()
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-current', 'true')

  // Drag Song 1 onto the top half of Song 3: it lands first, and the drop does not open it.
  await drag(page, 'Song 1', 'Song 3', 'top')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 3', 'Song 2'])
  await expect(status(page)).toHaveText('Moved Song 1, 1 of 3 in My project')
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-current', 'true')
  // Drag Song 3 onto the bottom half of Song 2: it lands last.
  await drag(page, 'Song 3', 'Song 2', 'bottom')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', 'Song 3'])
  await expect(page.locator('.cm-drop-before, .cm-drop-after, .cm-drop-end')).toHaveCount(0)

  await reloadStudio(page)
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', 'Song 3'])
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-current', 'true')
})

test('9. "Move to project" moves a song to another project, keeps it open with its tabs, and survives a reload (B-113)', async ({ page }) => {
  await fresh(page)
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  // Now: My project (Song 1, Song 2), Project 1 (Song 1), Project 2 (Song 1, open). Open Song 2 and give it a second tab.
  await item(page, 'Song 2').click()
  await page.getByRole('button', { name: 'New tab' }).click()
  await editor(page).click()
  await page.keyboard.type('"cp"')
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 2'])

  // From the keyboard: the button opens the menu on the first other project; Down, Enter moves.
  await item(page, 'Song 2').focus()
  const button = page.getByRole('button', { name: 'Move Song 2 to project' })
  await expect(button).toHaveAttribute('aria-haspopup', 'menu')
  await button.focus()
  await page.keyboard.press('Enter')
  const menu = page.getByRole('menu', { name: 'Move Song 2 to' })
  await expect(menu.getByRole('menuitem')).toHaveText(['Project 1', 'Project 2'])
  await expect(menu.getByRole('menuitem', { name: 'Project 1' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 1', 'Song 1', '▾Project 2', 'Song 1', 'Song 2'])
  await expect(status(page)).toHaveText('Moved Song 2 to Project 2, 2 of 2 in Project 2')
  await expect(item(page, 'Song 2')).toBeFocused()
  await expect(item(page, 'Song 2')).toHaveAttribute('aria-current', 'true')
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 2'])
  await expect.poll(() => text(page)).toBe('"cp"')

  // By pointer: drag it onto Project 1, which puts it at that project's end.
  const a = (await item(page, 'Song 2').boundingBox())!
  const b = (await item(page, 'Project 1').boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 })
  await expect(item(page, 'Project 1')).toHaveClass(/cm-drop-end/)
  await page.mouse.up()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 1', 'Song 1', 'Song 2', '▾Project 2', 'Song 1'])
  await expect(status(page)).toHaveText('Moved Song 2 to Project 1, 2 of 2 in Project 1')
  await expect(item(page, 'Song 2')).toHaveAttribute('aria-current', 'true')

  // By menu with the pointer, back to My project.
  await page.getByRole('button', { name: 'Move Song 2 to project' }).click()
  await page.getByRole('menuitem', { name: 'My project' }).click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', '▾Project 1', 'Song 1', '▾Project 2', 'Song 1'])
  await page.getByRole('button', { name: 'Move Song 2 to project' }).click()
  await page.getByRole('menuitem', { name: 'Project 2' }).click()

  await reloadStudio(page)
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 1', 'Song 1', '▾Project 2', 'Song 1', 'Song 2'])
  await expect(item(page, 'Song 2')).toHaveAttribute('aria-current', 'true')
  await expect(tablist(page).getByRole('tab')).toHaveText(['Tab 1', 'Tab 2'])
  const stored = await library(page)
  expect(stored.projects[2].songs[1]).toMatchObject({ id: 's2', name: 'Song 2' })
})

test('10. a drag cancelled with Escape moves nothing, and the next click on a song opens it (B-113)', async ({ page }) => {
  await fresh(page)
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'New song in My project' }).click()
  const a = (await item(page, 'Song 3').boundingBox())!
  const b = (await item(page, 'Song 1').boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.25, { steps: 5 })
  await expect(item(page, 'Song 1')).toHaveClass(/cm-drop-before/)
  await page.keyboard.press('Escape')
  await expect(page.locator('.cm-drop-before, .cm-drop-after, .cm-drop-end')).toHaveCount(0)
  await page.mouse.up()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', 'Song 3'])
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-current', 'true')

  await item(page, 'Song 2').click()
  await expect(item(page, 'Song 2')).toHaveAttribute('aria-current', 'true')
  await item(page, 'Song 1').click()
  await expect(item(page, 'Song 1')).toHaveAttribute('aria-current', 'true')
})

// B-168: projects reorder like songs, and the last move of either can be undone.
test('11. projects reorder by Alt+Shift+Up/Down and by drag, announced, undoable, and the order survives a reload (B-168)', async ({ page }) => {
  await fresh(page)
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'New project' }).click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 1', 'Song 1', '▾Project 2', 'Song 1'])

  // Project 2 up twice to the top, a third time does nothing; its songs go with it and the open song stays open.
  await item(page, 'Project 2').click()
  await expect(item(page, 'Project 2')).toBeFocused()
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 2', 'Song 1', '▾Project 1', 'Song 1'])
  await expect(status(page)).toHaveText('Moved Project 2, 2 of 3 projects')
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await expect(order(page)).toHaveText(['▾Project 2', 'Song 1', '▾My project', 'Song 1', '▾Project 1', 'Song 1'])
  await expect(status(page)).toHaveText('Moved Project 2, 1 of 3 projects')
  await expect(item(page, 'Project 2')).toBeFocused()
  await expect(item(page, 'Project 2')).toHaveAttribute('aria-posinset', '1')
  await expect(item(page, 'Song 1').first()).toHaveAttribute('aria-current', 'true')

  // Undo puts it back where the last move took it from, and gives the focus back to it.
  await page.getByRole('button', { name: 'Undo move' }).click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 2', 'Song 1', '▾Project 1', 'Song 1'])
  await expect(status(page)).toContainText('Move undone')
  await expect(item(page, 'Project 2')).toBeFocused()
  await expect(page.getByRole('button', { name: 'Undo move' })).toHaveCount(0)

  // Drag My project onto the bottom half of Project 1: it lands last, marked under Project 1's last song.
  {
    const a = (await item(page, 'My project').boundingBox())!
    const b = (await item(page, 'Project 1').boundingBox())!
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.75, { steps: 5 })
    await expect(tree(page).getByRole('treeitem', { name: 'Song 1', exact: true }).nth(2)).toHaveClass(/cm-drop-after/)
    await expect(item(page, 'Project 1')).not.toHaveClass(/cm-drop/)
    await page.mouse.up()
  }
  await expect(order(page)).toHaveText(['▾Project 2', 'Song 1', '▾Project 1', 'Song 1', '▾My project', 'Song 1'])
  await expect(status(page)).toContainText('Moved My project, 3 of 3 projects')
  // Drag it onto the top half of Project 2: it lands first, and the drop opens nothing.
  await drag(page, 'My project', 'Project 2', 'top')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 2', 'Song 1', '▾Project 1', 'Song 1'])
  await expect(item(page, 'Song 1').nth(1)).toHaveAttribute('aria-current', 'true')
  await expect(page.locator('.cm-drop-before, .cm-drop-after, .cm-drop-end')).toHaveCount(0)
  // A project dragged onto a song of another project lands after that project, marked under its last song.
  const songs = tree(page).getByRole('treeitem', { name: 'Song 1', exact: true })
  const a = (await item(page, 'Project 1').boundingBox())!
  const b = (await songs.first().boundingBox())!
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 })
  await expect(songs.first()).toHaveClass(/cm-drop-after/)
  await page.mouse.up()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 1', 'Song 1', '▾Project 2', 'Song 1'])

  // A new action ends the undo; the order is kept through a reload.
  await page.getByRole('button', { name: 'Undo move' }).waitFor()
  await page.getByRole('button', { name: 'New song in Project 1' }).click()
  await expect(page.getByRole('button', { name: 'Undo move' })).toHaveCount(0)
  await reloadStudio(page)
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', '▾Project 1', 'Song 1', 'Song 2', '▾Project 2', 'Song 1'])
  expect((await library(page)).projects.map((p: { name: string }) => p.name)).toEqual(['My project', 'Project 1', 'Project 2'])
})

test('12. the last song move, by keys, drag or menu, can be undone until the next change (B-168)', async ({ page }) => {
  await fresh(page)
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'New song in My project' }).click()
  await page.getByRole('button', { name: 'New project' }).click()
  await item(page, 'Song 3').click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', 'Song 3', '▾Project 1', 'Song 1'])

  // By keys: two moves, and undo takes back only the last.
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await page.keyboard.press('Alt+Shift+ArrowUp')
  await expect(order(page)).toHaveText(['▾My project', 'Song 3', 'Song 1', 'Song 2', '▾Project 1', 'Song 1'])
  await page.getByRole('button', { name: 'Undo move' }).click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 3', 'Song 2', '▾Project 1', 'Song 1'])
  await expect(status(page)).toContainText('Move undone')
  await expect(item(page, 'Song 3')).toBeFocused()
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-current', 'true')

  // By drag.
  await drag(page, 'Song 2', 'Song 3', 'top')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', 'Song 3', '▾Project 1', 'Song 1'])
  await page.getByRole('button', { name: 'Undo move' }).click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 3', 'Song 2', '▾Project 1', 'Song 1'])

  // By menu, to another project, then undone from the keyboard: the Undo button is in the tab order after the tree.
  await item(page, 'Song 3').click()
  await page.getByRole('button', { name: 'Move Song 3 to project' }).click()
  await page.getByRole('menuitem', { name: 'Project 1' }).click()
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', '▾Project 1', 'Song 1', 'Song 3'])
  await page.getByRole('button', { name: 'Undo move' }).focus()
  await page.keyboard.press('Enter')
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 3', 'Song 2', '▾Project 1', 'Song 1'])
  await expect(item(page, 'Song 3')).toHaveAttribute('aria-current', 'true')

  // Any other change ends the undo.
  await page.keyboard.press('Alt+Shift+ArrowDown')
  await expect(page.getByRole('button', { name: 'Undo move' })).toBeVisible()
  await renameFocused(page, 'Chorus')
  await expect(page.getByRole('button', { name: 'Undo move' })).toHaveCount(0)
  await reloadStudio(page)
  await expect(order(page)).toHaveText(['▾My project', 'Song 1', 'Song 2', 'Chorus', '▾Project 1', 'Song 1'])
})
