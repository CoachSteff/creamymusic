import { expect, test } from '@playwright/test'

// B-032: the About dialog shows the licence and the source URL.

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
})

test('About in the footer opens a dialog with the MIT licence and the source URL', async ({ page }) => {
  const about = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' })
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await about.click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('definition').first()).toContainText('MIT')
  await expect(dialog.getByRole('link', { name: 'MIT' })).toHaveAttribute('href', 'https://github.com/CoachSteff/creamymusic/blob/main/LICENSE')
  await expect(dialog.getByRole('link', { name: 'github.com/CoachSteff/creamymusic' })).toHaveAttribute('href', 'https://github.com/CoachSteff/creamymusic')
  await expect(dialog.getByRole('link', { name: 'docs/third-party.md' })).toHaveAttribute(
    'href',
    'https://github.com/CoachSteff/creamymusic/blob/main/docs/third-party.md',
  )
  // The desktop app cancels in-window navigation (desktop/src/window.ts), so every link asks for a new window,
  // which its window-open handler hands to the system browser.
  const links = dialog.getByRole('link')
  await expect(links).toHaveCount(3)
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute('target', '_blank')
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeFocused()
})

test('Escape and Close shut the dialog and give the focus back to About', async ({ page }) => {
  const about = page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Settings' })
  for (const close of ['Escape', 'Close'] as const) {
    await about.click()
    const dialog = page.getByRole('dialog', { name: 'Settings' })
    await expect(dialog).toBeVisible()
    if (close === 'Escape') await page.keyboard.press('Escape')
    else await dialog.getByRole('button', { name: 'Close' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(about).toBeFocused()
  }
})
