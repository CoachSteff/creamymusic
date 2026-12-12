// The main window and its security baseline (Electron security checklist).

import { BrowserWindow, shell, type BrowserWindowConstructorOptions } from 'electron'

export const APP_ORIGIN = 'app://creamymusic'
export const APP_URL = `${APP_ORIGIN}/index.html`

export function windowOptions(preload: string): BrowserWindowConstructorOptions {
  return {
    width: 1440,
    height: 900,
    minWidth: 800,
    minHeight: 560,
    title: 'Creamymusic',
    backgroundColor: '#393939',
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      webviewTag: false,
      navigateOnDragDrop: false,
      spellcheck: false,
      // A music app plays on the first keypress; the studio still starts audio from a user action.
      autoplayPolicy: 'no-user-gesture-required',
    },
  }
}

export function createMainWindow(preload: string): BrowserWindow {
  const win = new BrowserWindow(windowOptions(preload))
  const contents = win.webContents
  // No new windows and no navigation away from the app; http(s) links open in the system browser.
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${APP_ORIGIN}/`)) event.preventDefault()
  })
  contents.on('will-attach-webview', (event) => event.preventDefault())
  void win.loadURL(APP_URL)
  return win
}
