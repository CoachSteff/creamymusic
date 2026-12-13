import { fileURLToPath } from 'node:url'
import { test } from '@playwright/test'
import { waitForStudio } from './studio-page.ts'

// Regenerates docs/design/studio-{light,dark,stage}.png: `npm run screenshots -w @creamymusic/ui-studio`.
// Skipped in the normal e2e run so tests never rewrite committed files.
const out = (t: string) => fileURLToPath(new URL(`../../../docs/design/studio-${t}.png`, import.meta.url))

test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 to regenerate')

for (const theme of ['light', 'dark', 'stage'] as const) {
  test(`screenshot ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.evaluate((t) => {
      localStorage.clear()
      localStorage.setItem('creamymusic.theme.v1', t)
      localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
        active: 't1',
        tabs: [{ id: 't1', name: 'Tab 1', code: '"bd ~ ~ bd ~ ~ bd ~,\n ~ ~ sd ~ ~ ~ sd ~,\n hh*8"' }],
      }))
    }, theme)
    await page.reload()
    for (const name of ['Step grid', 'Mixer'])
      await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name }).click()
    await waitForStudio(page)
    await page.screenshot({ path: out(theme) })
  })
}

// B-023: docs/design/roll-{light,dark,stage}.png, the piano roll open under the code with a chord pattern.
const rollOut = (t: string) => fileURLToPath(new URL(`../../../docs/design/roll-${t}.png`, import.meta.url))
for (const theme of ['light', 'dark', 'stage'] as const) {
  test(`screenshot roll ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/')
    await page.evaluate((t) => {
      localStorage.clear()
      localStorage.setItem('creamymusic.theme.v1', t)
      localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({
        active: 't1',
        tabs: [{ id: 't1', name: 'Tab 1', code: '"c3 e3 g3 b3 c4 b3 g3 e3,\n c2 ~ ~ ~ g2 ~ ~ ~"' }],
      }))
      localStorage.setItem('creamymusic.layout.v1', JSON.stringify({ open: { pianoRoll: true }, sizes: { pianoRoll: 420 } }))
    }, theme)
    await page.reload()
    await page.getByRole('button', { name: 'g3, step 3', exact: true }).focus()
    await waitForStudio(page)
    await page.screenshot({ path: rollOut(theme) })
  })
}
