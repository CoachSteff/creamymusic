import { expect, test } from '@playwright/test'
import { openStudio } from './studio-page.ts'

// B-116: __creamDebug.mounted is false until the studio's first commit and true after its mount effects, and a
// call made as soon as openStudio returns is not overwritten by a mount effect.

test('mounted is false when the hook appears and turns true only once the studio is on screen', async ({ page }) => {
  await page.addInitScript(() => {
    const seen = { atCreate: undefined as boolean | undefined, studioWhenTrue: undefined as boolean | undefined }
    ;(window as unknown as { mountSeen: typeof seen }).mountSeen = seen
    let hook: Record<string, unknown> | undefined
    Object.defineProperty(window, '__creamDebug', {
      configurable: true,
      get: () => hook,
      set: (value: Record<string, unknown>) => {
        seen.atCreate = value.mounted as boolean
        let mounted = value.mounted
        // Watch the flag: when it turns true, is the studio already in the DOM?
        Object.defineProperty(value, 'mounted', {
          configurable: true,
          enumerable: true,
          get: () => mounted,
          set: (v: unknown) => {
            // The editor and the hook's extras come from the studio's mount effects, so all must be there by now.
            if (v === true && mounted !== true)
              seen.studioWhenTrue = document.querySelector('.cm-content') !== null && 'agentEdit' in value && 'gridOps' in value
            mounted = v
          },
        })
        hook = value
      },
    })
  })
  await openStudio(page)
  const seen = await page.evaluate(() => (window as unknown as { mountSeen: unknown }).mountSeen)
  expect(seen).toEqual({ atCreate: false, studioWhenTrue: true })
  expect(await page.evaluate(() => window.__creamDebug!.mounted)).toBe(true)
})

test('setCps straight after openStudio keeps its tempo after the first render', async ({ page }) => {
  await openStudio(page)
  await page.evaluate(() => window.__creamDebug!.setCps(0.8))
  // Let every pending effect and re-render run: a few frames, and the sample bank's state change.
  await expect.poll(() => page.evaluate(() => window.__creamDebug!.samples), { timeout: 15_000 }).not.toBe('loading')
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  expect(await page.evaluate(() => window.__creamDebug!.cps)).toBe(0.8)
  await expect(page.getByRole('group', { name: 'Tempo' }).getByRole('spinbutton', { name: 'BPM' })).toHaveValue('192')
})
