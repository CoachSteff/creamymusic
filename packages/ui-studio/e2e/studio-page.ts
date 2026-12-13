import type { Page } from '@playwright/test'

// B-116: the debug hook exists as soon as the Transport is created, which in WebKit is before React's first
// commit, so a call made then can be undone by a mount effect. These open or reload the page and return only once
// the studio has mounted (`__creamDebug.mounted`). Every spec that reads __creamDebug after a goto or reload uses them.

export async function waitForStudio(page: Page) {
  await page.waitForFunction(() => window.__creamDebug?.mounted === true)
}

export async function openStudio(page: Page, url = '/') {
  const response = await page.goto(url)
  await waitForStudio(page)
  return response
}

export async function reloadStudio(page: Page) {
  const response = await page.reload()
  await waitForStudio(page)
  return response
}
