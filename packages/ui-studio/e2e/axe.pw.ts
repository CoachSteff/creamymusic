import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { waitForStudio } from './studio-page.ts'

// B-017, criterion 6: axe finds nothing, apart from the CS-Workx brand pairs that
// scripts/design-check.mjs lists as accepted by Steff. Those pairs are read from the script, not retyped.
const script = fileURLToPath(new URL('../../../scripts/design-check.mjs', import.meta.url))
const accepted = new Set(
  [...execFileSync('node', [script], { encoding: 'utf8' }).matchAll(/accepted by Steff[^\n]*?(#[0-9A-Fa-f]{6}) on (#[0-9A-Fa-f]{6})/g)].map(
    ([, fg, bg]) => `${fg.toLowerCase()} on ${bg.toLowerCase()}`,
  ),
)

test('the accepted brand pairs are read from design-check', () => {
  expect(accepted.has('#00bfff on #fbf9f6')).toBe(true)
  expect(accepted.has('#ffffff on #00bfff')).toBe(true)
})

for (const theme of ['light', 'dark', 'stage'] as const) {
  // B-076: 'default' has Code as the canvas view; the canvas cases make each other built view the main one.
  for (const panels of ['default', 'all panels', 'step grid', 'piano roll', 'library', 'library move menu', 'library undo move', 'canvas step grid', 'canvas piano roll', 'canvas arpeggiator', 'keyboard', 'canvas keyboard', 'polymeter', 'row chance', 'mixer', 'mixer rows', 'about', 'status focused', 'canvas arrange', 'canvas arrange new', 'canvas arrange open', 'canvas arpeggiator empty', 'canvas piano roll empty', 'piano roll empty', 'new tab', 'canvas step grid read-only rows'] as const) {
    test(`axe: ${theme}, ${panels}`, async ({ page, browserName }) => {
      // No colour transitions, so axe reads settled colours rather than a toggle mid-fade.
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.evaluate((t) => {
        localStorage.clear()
        localStorage.setItem('creamymusic.theme.v1', t)
        // B-018: three editor tabs open, the second one active.
        localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
          active: 't2',
          tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: `"bd*${n}"` })),
        }))
      }, theme)
      // B-022: with the step grid, the active tab holds code the grid can show, and one cell has the focus.
      // B-023: with the piano roll, the active tab holds notes and one note is selected.
      if (panels === 'piano roll' || panels === 'canvas piano roll' || panels === 'canvas arpeggiator')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 2 ? '"c3 e3 g3 ~, c2*4"' : `"bd*${n}"` })),
          }))
        })
      // B-103: the piano roll also shows a note of two steps, with its end handle.
      if (panels === 'piano roll' || panels === 'canvas piano roll')
        await page.evaluate(() => {
          const tabs = JSON.parse(localStorage.getItem('creamymusic.tabs.v1')!)
          tabs.tabs[1].code = '"c3 e3 g3@2, c2*4"'
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify(tabs))
        })
      if (panels === 'step grid' || panels === 'canvas step grid')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 2 ? '"bd ~ sd ~, hh*4"' : `"bd*${n}"` })),
          }))
        })
      // B-104: a polymeter (3 against 2 steps) in the step grid and the piano roll at once.
      if (panels === 'polymeter')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 2 ? '"c3 e3 g3, c2 g2"' : `"bd*${n}"` })),
          }))
          localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { grid: true, pianoRoll: true } }))
        })
      // B-216: hh at two step counts, its rows drawn read only under the editable ones.
      if (panels === 'canvas step grid read-only rows')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 2 ? '"bd hh sd hh, ~ cp bd cp, hh*8"' : `"bd*${n}"` })),
          }))
        })
      // B-136: a ? on a whole row, with its amount on the grid's row headers and under the piano roll.
      if (panels === 'row chance')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 2 ? '"[c3 ~ e3 ~]?0.3, c2*4"' : `"bd*${n}"` })),
          }))
          localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { grid: true, pianoRoll: true } }))
        })
      // B-172: layers with mixer nodes, their settings on the grid's row headers and under the piano roll.
      if (panels === 'mixer rows')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 2 ? '"[c3 e3 g3 ~]^gain(0.5)^solo, [c2 ~ ~ ~]^pan(0.25)^mute"' : `"bd*${n}"` })),
          }))
          localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { grid: true, pianoRoll: true } }))
        })
      // B-033: the mixer with three strips, one muted (a pressed toggle), one soloed and one level focused.
      if (panels === 'mixer')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 2 ? '"bd*4^gain(0.5), hh*8^pan(0.25)^mute, [c3 e3]^solo"' : `"bd*${n}"` })),
          }))
          localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { mixer: true }, sizes: { mixer: 420 } }))
        })
      // B-035: the Arrange view of an arrangement with two tracks, one muted and one soloed, and a clip of a missing tab.
      // B-227: a pattern tab shown in Arrange, with an arrangement in Tab 3 to open.
      if (panels === 'canvas arrange open')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({ id: `t${n}`, name: `Tab ${n}`, code: n === 3 ? '"^arrange(^track(^clip(t1,0,4)))"' : `"bd*${n}"` })),
          }))
        })
      if (panels === 'canvas arrange')
        await page.evaluate(() => {
          localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
            active: 't2',
            tabs: [1, 2, 3].map((n) => ({
              id: `t${n}`,
              name: `Tab ${n}`,
              code: n === 2 ? '"^arrange(^track(^clip(t1,0,4) ^clip(t3,4,2))^mute, ^track(^clip(t9,2,4))^solo)"' : `"bd*${n}"`,
            })),
          }))
        })
      // B-218: the empty states of the arpeggiator and the piano roll, on a tab of sounds only (bd*2).
      if (panels === 'piano roll empty')
        await page.evaluate(() => localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { pianoRoll: true }, sizes: { pianoRoll: 420 } })))
      // B-075: the library column open with two projects, the second song open and a project focused.
      if (panels === 'library' || panels === 'library move menu' || panels === 'library undo move')
        await page.evaluate(() => {
          const tabs = JSON.parse(localStorage.getItem('creamymusic.tabs.v1')!)
          const song = (n: number) => ({ id: `s${n}`, name: `Song ${n}`, cps: 0.5, tabs })
          localStorage.setItem('creamymusic.library.v1', JSON.stringify({
            active: 's2',
            seq: 5,
            projects: [{ id: 'p1', name: 'Album', songs: [song(1), song(2)] }, { id: 'p4', name: 'Sketches', songs: [song(3)] }],
          }))
          localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ library: true }))
        })
      await page.reload()
      if (panels === 'library') {
        await page.getByRole('treeitem', { name: 'Sketches' }).click()
        await expect(page.getByRole('treeitem', { name: 'Sketches' })).toBeFocused()
      }
      // B-168: a project moved from the keyboard, with its announcement and the Undo move button.
      if (panels === 'library undo move') {
        await page.getByRole('treeitem', { name: 'Sketches' }).click()
        await page.keyboard.press('Alt+Shift+ArrowUp')
        await expect(page.getByRole('button', { name: 'Undo move' })).toBeVisible()
      }
      // B-113: the "Move to project" menu open on the open song.
      if (panels === 'library move menu') {
        await page.getByRole('button', { name: 'Move Song 2 to project' }).click()
        await expect(page.getByRole('menuitem', { name: 'Sketches' })).toBeFocused()
      }
      if (panels === 'all panels')
        for (const name of ['Step grid', 'Piano roll', 'Keyboard', 'Mixer'])
          await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name }).click()
      if (panels === 'step grid') {
        await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Step grid' }).click()
        await page.getByRole('button', { name: 'bd, step 1', exact: true }).focus()
        await expect(page.getByRole('grid')).toBeVisible()
      }
      if (panels === 'piano roll') {
        await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Piano roll' }).click()
        await page.getByRole('button', { name: 'e3, step 2', exact: true }).focus()
        await expect(page.getByTestId('piano-roll')).toBeVisible()
        await expect(page.getByRole('button', { name: 'g3, step 3, 2 steps', exact: true })).toBeVisible()
      }
      if (panels === 'polymeter') {
        await expect(page.getByRole('grid', { name: 'Step grid, 6 steps, polymeter' })).toBeVisible()
        await expect(page.getByRole('button', { name: 'c2, step 1, 3 steps', exact: true })).toBeVisible()
        await page.getByRole('button', { name: 'c2, step 1 of 2', exact: true }).focus()
      }
      if (panels === 'row chance') {
        await expect(page.getByTestId('row-chance')).toHaveCount(2)
        await expect(page.getByTestId('roll-chance')).toBeVisible()
        await page.getByRole('button', { name: 'c3, step 1, plays at random', exact: true }).first().focus()
      }
      if (panels === 'mixer rows') {
        await expect(page.getByTestId('row-mixer')).toHaveCount(4)
        await expect(page.getByTestId('roll-mixer')).toHaveCount(2)
        await page.getByRole('button', { name: 'c2, step 1', exact: true }).first().focus()
      }
      if (panels === 'mixer') {
        await expect(page.getByTestId('mixer-panel').getByRole('region')).toHaveCount(3)
        await expect(page.getByRole('button', { name: 'Mute Track 2' })).toHaveAttribute('aria-pressed', 'true')
        await page.getByRole('slider', { name: 'Track 1 level' }).focus()
      }
      // B-032: the About dialog open, with the focus on Close. B-210: with what this browser can do, and the MIDI
      // outputs shown (a list, or the reason MIDI cannot start).
      if (panels === 'about') {
        await page.getByRole('contentinfo').getByRole('button', { name: 'About' }).click()
        const dialog = page.getByRole('dialog', { name: 'About Creamymusic' })
        await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
        await expect(dialog.getByTestId('capabilities')).toBeVisible()
        await dialog.getByRole('button', { name: 'Show MIDI outputs' }).click()
        // Headless Firefox leaves the request on its permission prompt, which nobody answers.
        if (browserName !== 'firefox') await expect(dialog.getByTestId('midi-outputs').or(dialog.getByRole('alert'))).toBeVisible()
      }
      // B-078: the keyboard with C4 held down by the mouse, so the pressed key is checked too.
      if (panels === 'keyboard') {
        await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Keyboard' }).click()
        // B-163: a rooted sample chosen, so its root label and tooltip are checked too.
        await page.getByLabel('Instrument').selectOption('flbass')
        await page.getByRole('button', { name: 'C4', exact: true }).hover()
        await page.mouse.down()
        await expect(page.getByRole('button', { name: 'C4', exact: true })).toHaveAttribute('aria-pressed', 'true')
      }
      // B-182: the transport status focused, so its unfolded full text is checked too.
      if (panels === 'status focused') {
        await page.getByRole('button', { name: 'Stop', exact: true }).focus()
        await page.keyboard.press('Tab')
        await expect(page.getByTestId('transport-status')).toBeFocused()
      }
      if (panels === 'piano roll empty') await page.getByRole('button', { name: 'Try a melody' }).focus()
      // B-218: a new, empty tab, its editor focused with the example pattern as a placeholder.
      if (panels === 'new tab') {
        await page.getByRole('button', { name: 'New tab' }).click()
        await expect(page.locator('.cm-placeholder')).toBeVisible()
        await expect(page.locator('.cm-content')).toBeFocused()
      }
      const canvasView = { 'canvas step grid': 'Step grid', 'canvas piano roll': 'Piano roll', 'canvas arpeggiator': 'Arpeggiator', 'canvas keyboard': 'Keyboard', 'canvas arrange': 'Arrange', 'canvas arrange new': 'Arrange', 'canvas arrange open': 'Arrange', 'canvas arpeggiator empty': 'Arpeggiator', 'canvas piano roll empty': 'Piano roll', 'canvas step grid read-only rows': 'Step grid' }[panels as string]
      if (canvasView) {
        await page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name: canvasView }).click()
        await expect(page.getByTestId('panel-code').getByRole('heading', { name: canvasView })).toBeVisible()
        if (panels === 'canvas step grid') await page.getByRole('button', { name: 'bd, step 1', exact: true }).focus()
        if (panels === 'canvas piano roll') await page.getByRole('button', { name: 'e3, step 2', exact: true }).focus()
        if (panels === 'canvas arpeggiator empty') await expect(page.getByTestId('arp-empty')).toBeVisible()
        if (panels === 'canvas piano roll empty') await expect(page.getByTestId('roll-empty')).toBeVisible()
        if (panels === 'canvas step grid read-only rows') {
          await expect(page.getByTestId('grid-readonly-rows')).toBeVisible()
          await page.getByRole('button', { name: 'bd, step 1 of 4', exact: true }).focus()
        }
        if (panels === 'canvas arrange') {
          await expect(page.getByRole('button', { name: 'Mute Track 1' })).toHaveAttribute('aria-pressed', 'true')
          await expect(page.getByRole('button', { name: /^t9 \(missing\)/ })).toBeVisible()
          await page.getByRole('button', { name: /^Tab 3, bars 5 to 6/ }).focus()
        }
        // B-194: New arrangement from a pattern tab's hint: a new tab with an empty arrangement and its empty state.
        if (panels === 'canvas arrange open') await page.getByRole('button', { name: 'Open Tab 3', exact: true }).focus()
        if (panels === 'canvas arrange new') {
          await page.getByRole('button', { name: 'New arrangement' }).click()
          await expect(page.getByTestId('arrange-empty')).toBeVisible()
          await expect(page.getByTestId('tabs-notice')).toHaveText('Opened Arrangement 1, an empty arrangement. Add a clip to it.')
        }
      }
      await waitForStudio(page)
      // B-227: the code tabs show in every canvas view.
      await expect(page.getByRole('tablist', { name: 'Code tabs' }).getByRole('tab')).toHaveCount(panels === 'new tab' || panels === 'canvas arrange new' ? 4 : 3)

      const { violations } = await new AxeBuilder({ page }).analyze()
      const remaining = violations
        .map((v) => {
          if (v.id !== 'color-contrast') return v
          const nodes = v.nodes.filter((n) => {
            const d = n.any.find((c) => c.id === 'color-contrast')?.data as { fgColor?: string; bgColor?: string } | undefined
            return !(d?.fgColor && d.bgColor && accepted.has(`${d.fgColor.toLowerCase()} on ${d.bgColor.toLowerCase()}`))
          })
          return { ...v, nodes }
        })
        .filter((v) => v.nodes.length > 0)
      expect(remaining.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target.join(' ')) }))).toEqual([])
    })
  }
}
