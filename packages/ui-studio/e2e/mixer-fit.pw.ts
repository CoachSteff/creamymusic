import { expect, test, type Locator, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-211: at the panel's default height every mixer strip shows whole, before and after a click on Mute; each strip
// names its track once, its controls read "Level" and "Pan", and a short fader drag is a small change in level.

const code = '"c3 e3 g3 b3, c2 ~ g2 ~"'

async function coldOpen(page: Page) {
  await openStudio(page)
  await page.evaluate((c) => {
    localStorage.clear()
    localStorage.setItem('creamymusic.tabs.v1', JSON.stringify({ active: 't1', tabs: [{ id: 't1', name: 'Tab 1', code: c }] }))
  }, code)
  await reloadStudio(page)
  await page.getByRole('group', { name: 'Panels' }).getByRole('button', { name: 'Mixer', exact: true }).click()
  await expect(page.getByTestId('mixer-panel')).toBeVisible()
}

const body = (page: Page) => page.locator('#panel-mixer .cm-panel-body')
const strip = (page: Page, i: number) => page.getByTestId(`strip-${i}`)

/** Every part of every strip lies inside the panel body's box, and the body has nothing to scroll. */
async function expectWhole(page: Page) {
  const outer = (await body(page).boundingBox())!
  const inside = async (part: Locator, what: string) => {
    const b = (await part.boundingBox())!
    expect(b, what).not.toBeNull()
    expect.soft(b.y, `${what} top`).toBeGreaterThanOrEqual(outer.y)
    expect.soft(b.y + b.height, `${what} bottom`).toBeLessThanOrEqual(outer.y + outer.height)
    expect.soft(b.x, `${what} left`).toBeGreaterThanOrEqual(outer.x)
    expect.soft(b.x + b.width, `${what} right`).toBeLessThanOrEqual(outer.x + outer.width)
  }
  for (const i of [0, 1]) {
    const s = strip(page, i)
    const name = `Track ${i + 1}`
    await inside(s, `strip ${i}`)
    await inside(s.getByText(name, { exact: true }), `${name} name`)
    await inside(s.getByRole('img', { name: `${name} level meter` }), `${name} meter`)
    await inside(s.getByRole('slider', { name: `${name} level` }), `${name} fader`)
    await inside(s.getByRole('slider', { name: `${name} pan` }), `${name} pan`)
    await inside(s.getByRole('button', { name: `Mute ${name}` }), `${name} Mute`)
    await inside(s.getByRole('button', { name: `Solo ${name}` }), `${name} Solo`)
  }
  const scroll = await body(page).evaluate((el) => ({ top: el.scrollTop, over: el.scrollHeight - el.clientHeight }))
  expect(scroll).toEqual({ top: 0, over: 0 })
}

// Steff's 14-inch MacBook Pro (1800x1169 at 2x, and 1800x1040 with the browser's own bars), 1440x900, and as
// extras the two common sizes the audit also measured.
const sizes = [
  { width: 1800, height: 1169, scale: 2 },
  { width: 1800, height: 1040, scale: 2 },
  { width: 1440, height: 900, scale: 1 },
  { width: 1280, height: 720, scale: 1 },
  { width: 1920, height: 1080, scale: 1 },
]
for (const { width, height, scale } of sizes) {
  test.describe(`at ${width}x${height}@${scale}x`, () => {
    test.use({ viewport: { width, height }, deviceScaleFactor: scale })
    test('every strip shows whole, also after a click on Mute', async ({ page }) => {
      await coldOpen(page)
      await expectWhole(page)
      await strip(page, 1).getByRole('button', { name: 'Mute Track 2' }).click()
      await expect(strip(page, 1).getByRole('button', { name: 'Mute Track 2' })).toHaveAttribute('aria-pressed', 'true')
      await expectWhole(page)
    })
  })
}

test('each strip names its track once, and its controls read Level and Pan', async ({ page }) => {
  await coldOpen(page)
  for (const i of [0, 1]) {
    const text = await strip(page, i).innerText()
    expect(text.match(new RegExp(`Track ${i + 1}`, 'gi')) ?? []).toHaveLength(1)
    await expect(strip(page, i).getByText('Level', { exact: true })).toBeVisible()
    await expect(strip(page, i).getByText('Pan', { exact: true })).toBeVisible()
  }
})

test('a 40 px fader drag from 0 dB moves the level by at most 6 dB', async ({ page }) => {
  await coldOpen(page)
  const fader = strip(page, 0).getByRole('slider', { name: 'Track 1 level' })
  await expect(fader).toHaveAttribute('aria-valuetext', '0.0 dB')
  const thumb = (await fader.locator('.cm-fader-thumb').boundingBox())!
  const x = thumb.x + thumb.width / 2
  const y = thumb.y + thumb.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y + 40, { steps: 5 })
  await page.mouse.up()
  await expect.poll(() => page.evaluate(() => document.querySelector('.cm-content')!.textContent)).toMatch(/\^gain\(/)
  const gain = Number((await page.evaluate(() => document.querySelector('.cm-content')!.textContent))!.match(/\^gain\(([\d.]+)\)/)![1])
  const db = 20 * Math.log10(gain)
  expect(db).toBeLessThan(0)
  expect(db).toBeGreaterThanOrEqual(-6)
})
