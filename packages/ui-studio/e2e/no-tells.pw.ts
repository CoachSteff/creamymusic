import { expect, test, type Page } from '@playwright/test'
import { openStudio, waitForStudio } from './studio-page.ts'

// B-210: no screen of the B-209 audit's capture list shows an unfinished tell: a placeholder, "not built yet", a
// backlog number, a TODO or filler text, in the visible text or in any title, aria-label or placeholder attribute.

const TELLS = /placeholder|not built yet|B-\d{3}|TODO|lorem/i
const MELODY = '"c3 e3 g3 b3, c2 ~ g2 ~"'
const PANELS = ['Step grid', 'Piano roll', 'Arpeggiator', 'Keyboard', 'Mixer']

// B-249: the tool panels open from their rails on the right.
const panels = (page: Page) => page.locator('.rails')
const canvas = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Canvas view' }).getByRole('radio', { name, exact: true })
const about = (page: Page) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' })

async function typeCode(page: Page, code: string) {
  await page.locator('.cm-content').first().click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.insertText(code)
}

async function play(page: Page) {
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.waitForFunction(() => window.__creamDebug!.audioReady && window.__creamDebug!.eventTimes.length > 1)
}

const screens: Record<string, (page: Page, browserName: string) => Promise<void>> = {
  'cold code': async () => {},
  // B-249: the Assistant panel says what the assistant will do, with no tell.
  'assistant open': (page) => panels(page).getByRole('button', { name: 'Assistant' }).click(),
  'code playing': play,
  'code error': (page) => typeCode(page, '"bd hh [sd hh"'),
  'code two tabs': (page) => page.getByRole('button', { name: 'New tab' }).click(),
  'canvas arrange': (page) => canvas(page, 'Arrange').click(),
  'canvas arrange new': async (page) => {
    await canvas(page, 'Arrange').click()
    await page.getByTestId('arrange-new').first().click()
    await expect(page.getByTestId('arrange-empty')).toBeVisible()
  },
  'canvas step grid': (page) => canvas(page, 'Step grid').click(),
  'canvas piano roll': (page) => canvas(page, 'Piano roll').click(),
  'canvas piano roll melody': async (page) => {
    await typeCode(page, MELODY)
    await canvas(page, 'Piano roll').click()
  },
  'canvas arpeggiator': (page) => canvas(page, 'Arpeggiator').click(),
  'canvas keyboard': (page) => canvas(page, 'Keyboard').click(),
  ...Object.fromEntries(PANELS.map((name) => [`panel ${name}`, (page: Page) => panels(page).getByRole('button', { name }).click()])),
  'panel mixer melody playing': async (page) => {
    await typeCode(page, MELODY)
    await panels(page).getByRole('button', { name: 'Mixer' }).click()
    await play(page)
  },
  'every panel': async (page) => {
    for (const name of PANELS) await panels(page).getByRole('button', { name }).click()
  },
  'library open': (page) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click(),
  'library move menu': async (page) => {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
    await page.getByRole('button', { name: 'New project' }).click()
    await page.getByRole('button', { name: 'Move Song 1 to project' }).click()
    await expect(page.getByRole('menu')).toBeVisible()
  },
  about: async (page) => {
    await about(page).click()
    await expect(page.getByRole('dialog', { name: 'Settings' }).getByTestId('capabilities')).toBeVisible()
  },
  'about MIDI outputs': async (page, browserName) => {
    await about(page).click()
    const midi = page.getByRole('dialog').getByRole('region', { name: 'MIDI outputs' })
    await midi.getByRole('button', { name: 'Show MIDI outputs' }).click()
    // A list where MIDI starts; a reason where it cannot (WebKit has no Web MIDI, headless may refuse it). Headless
    // Firefox leaves the request on its permission prompt, which nobody answers, so there is nothing more to wait for.
    if (browserName !== 'firefox') await expect(midi.getByTestId('midi-outputs').or(midi.getByRole('alert'))).toBeVisible()
  },
}

/** Every line of visible text and every title, aria-label and placeholder attribute that matches TELLS. */
function tells(page: Page) {
  return page.evaluate((source) => {
    const re = new RegExp(source, 'i')
    const hits = document.body.innerText.split('\n').map((l) => l.trim()).filter((l) => re.test(l))
    for (const el of document.querySelectorAll('[title],[aria-label],[placeholder]'))
      for (const a of ['title', 'aria-label', 'placeholder']) {
        const v = el.getAttribute(a)
        if (v && re.test(v)) hits.push(`${a}="${v}"`)
      }
    return hits
  }, TELLS.source)
}

for (const theme of ['light', 'dark', 'stage'] as const)
  for (const [name, steps] of Object.entries(screens))
    test(`no tells: ${theme}, ${name}`, async ({ page, browserName }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await page.goto('/')
      await page.evaluate((t) => {
        localStorage.clear()
        localStorage.setItem('creamymusic.theme.v1', t)
      }, theme)
      await page.reload()
      await waitForStudio(page)
      await steps(page, browserName)
      expect(await tells(page)).toEqual([])
      if (name.includes('playing')) await page.getByRole('button', { name: 'Stop', exact: true }).click()
    })

test('the rails have no Timeline and end with the Assistant; Settings holds what this browser can do', async ({ page }) => {
  await openStudio(page)
  await expect(panels(page).getByRole('button')).toHaveText([...PANELS, 'Assistant'])
  await expect(page.getByTestId('panel-chat')).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Assistant' })).toHaveCount(0)
  await expect(page.getByTestId('capabilities')).toBeHidden()
  await about(page).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  await expect(dialog.getByRole('heading', { name: 'This browser' })).toBeVisible()
  await expect(dialog.getByTestId('capabilities')).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Show MIDI outputs' })).toBeVisible()
  await expect(dialog).not.toContainText(/cross-origin|UDP|buffers|AI model available/i)
})
