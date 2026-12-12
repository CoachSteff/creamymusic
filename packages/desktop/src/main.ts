// The Electron main process: serves the built studio over app://, grants MIDI to the app only, and owns the
// OSC bridge and the LLM proxy.

import { join } from 'node:path'
import { app, ipcMain, net, protocol, session } from 'electron'
import { LlmProxy } from './llm.ts'
import { OscBridge } from './osc-bridge.ts'
import { appProtocolHandler } from './protocol.ts'
import { registerIpc } from './ipc.ts'
import { APP_ORIGIN, createMainWindow } from './window.ts'

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
])

const ALLOWED_PERMISSIONS = new Set(['midi', 'midiSysex'])
const isApp = (origin: string | undefined) => origin === APP_ORIGIN || origin?.startsWith(`${APP_ORIGIN}/`) === true

app.whenReady().then(() => {
  const ses = session.defaultSession
  protocol.handle('app', appProtocolHandler(join(__dirname, 'renderer')))
  ses.setPermissionRequestHandler((contents, permission, callback) => {
    callback(ALLOWED_PERMISSIONS.has(permission) && isApp(contents.getURL()))
  })
  ses.setPermissionCheckHandler((_contents, permission, origin) => ALLOWED_PERMISSIONS.has(permission) && isApp(origin))

  const osc = new OscBridge()
  const llm = new LlmProxy((url, init) => net.fetch(url, init), process.env)
  registerIpc(ipcMain, { osc, llm })
  app.on('will-quit', () => osc.close())

  createMainWindow(join(__dirname, 'preload.cjs'))
})

app.on('window-all-closed', () => app.quit())
