import { createSocket, type Socket } from 'node:dgram'
import { expect, test } from '@playwright/test'
import { decodeOscMessage, encodeOscMessage } from '../src/osc.ts'
import { launch } from './app.ts'

async function bindWhenFree(port: number, timeoutMs = 40_000): Promise<Socket> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    const socket = createSocket('udp4')
    const error = await new Promise<NodeJS.ErrnoException | null>((resolve) => {
      socket.once('error', resolve)
      socket.bind(port, '127.0.0.1', () => resolve(null))
    })
    if (!error) return socket
    socket.close()
    if (error.code !== 'EADDRINUSE' || Date.now() > deadline) throw error
    await new Promise((r) => setTimeout(r, 250))
  }
}

// Criterion 3: the main process sends /creamymusic/test to UDP 127.0.0.1:57120 (SuperCollider's default port),
// and a listener here receives and decodes it byte for byte.
test('the OSC bridge sends /creamymusic/test to 127.0.0.1:57120', async () => {
  // B-110: a second desktop run on this machine may hold 57120 for a few seconds; wait for it rather than fail.
  const listener = await bindWhenFree(57120)
  const received = new Promise<Buffer>((resolve) => listener.once('message', resolve))
  const { page, close } = await launch()
  try {
    const message = { address: '/creamymusic/test', args: [440, 0.5, 'bd', true] }
    await page.evaluate(
      (m) => (window as unknown as { creamymusicDesktop: { osc: { send(t: unknown, m: unknown): Promise<void> } } })
        .creamymusicDesktop.osc.send({ host: '127.0.0.1', port: 57120 }, m),
      message,
    )
    const packet = new Uint8Array(await received)
    // Written out by hand from the OSC 1.0 rules: padded address, ",ifsT", int32 440, float32 0.5, "bd".
    const expected = Uint8Array.from([
      ...Buffer.from('/creamymusic/test'), 0, 0, 0,
      ...Buffer.from(',ifsT'), 0, 0, 0,
      0x00, 0x00, 0x01, 0xb8,
      0x3f, 0x00, 0x00, 0x00,
      ...Buffer.from('bd'), 0, 0,
    ])
    expect([...packet]).toEqual([...expected])
    expect([...packet]).toEqual([...encodeOscMessage(message)])
    expect(decodeOscMessage(packet)).toEqual(message)
  } finally {
    await close()
    listener.close()
  }
})

test('the OSC bridge rejects a malformed target or address', async () => {
  const { page, close } = await launch()
  try {
    const send = (target: unknown, message: unknown) =>
      page.evaluate(
        ([t, m]) => (window as unknown as { creamymusicDesktop: { osc: { send(t: unknown, m: unknown): Promise<void> } } })
          .creamymusicDesktop.osc.send(t, m).then(() => 'sent', (e: Error) => e.message),
        [target, message] as const,
      )
    expect(await send({ host: 'example.com', port: 57120 }, { address: '/a', args: [] })).toContain('IP address')
    expect(await send({ host: '127.0.0.1', port: 0 }, { address: '/a', args: [] })).toContain('port')
    expect(await send({ host: '127.0.0.1', port: 57121 }, { address: 'no-slash', args: [] })).toContain('Invalid OSC address')
  } finally {
    await close()
  }
})
