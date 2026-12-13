import { expect, test, type Page } from '@playwright/test'
import { openStudio, reloadStudio } from './studio-page.ts'

// B-149: a song opened a second time takes over the EditorStates its first editor made (B-139). Every editor
// extension must still reach the mounted editor then, not the unmounted one: typing is stored, Ctrl+Enter plays,
// Ctrl+. stops, and the sounding highlight moves. The marks are sampled once per animation frame, after the
// highlight's own frame callback, as in highlight.pw.ts.

const song = (page: Page, name: string) =>
  page.getByRole('tree', { name: 'Projects and songs' }).getByRole('treeitem', { name, exact: true })

async function startSampling(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { marks: string[]; stopSampling: () => void }
    w.marks = []
    let id = 0
    const sample = () => {
      w.marks.push([...document.querySelectorAll('.cm-sounding')].map((e) => e.textContent).sort().join('|'))
      id = requestAnimationFrame(sample)
    }
    id = requestAnimationFrame(sample)
    w.stopSampling = () => cancelAnimationFrame(id)
  })
}

const stopSampling = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { marks: string[]; stopSampling: () => void }
    w.stopSampling()
    return w.marks
  })

test('a reopened song\'s editor stores typing, plays and stops on its keys, and shows the sounding token', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => localStorage.clear())
  await reloadStudio(page)
  const code = page.locator('.cm-content')
  const status = page.getByTestId('transport-status')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Projects' }).click()
  await page.getByRole('button', { name: 'New song in My project' }).click()
  await expect(song(page, 'Song 2')).toHaveAttribute('aria-current', 'true')
  await song(page, 'Song 1').click()
  await expect(song(page, 'Song 1')).toHaveAttribute('aria-current', 'true')
  await page.evaluate(() => window.__creamDebug!.setCps(1))

  await code.click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('"c3 e3"')
  await expect(code).toHaveText('"c3 e3"')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('creamymusic.library.v1') ?? '')).toContain('\\"c3 e3\\"')

  await startSampling(page)
  await page.keyboard.press('Control+Enter')
  await expect(status).toContainText('Playing')
  expect(await page.evaluate(() => window.__creamDebug!.playedEvents!(1))).toEqual(['0-1/2 c3', '1/2-1 e3'])
  // The mark moves from c3 to e3 and back: both are seen, one at a time.
  await expect.poll(async () => {
    const marks = await page.evaluate(() => (window as unknown as { marks: string[] }).marks)
    return ['c3', 'e3'].every((m) => marks.includes(m))
  }, { timeout: 10_000 }).toBe(true)
  const marks = await stopSampling(page)
  expect(marks.filter((m) => m !== '' && m !== 'c3' && m !== 'e3')).toEqual([])

  await page.keyboard.press('Control+.')
  await expect(status).toContainText('Stopped')
  await expect(page.locator('.cm-sounding')).toHaveCount(0)
})
