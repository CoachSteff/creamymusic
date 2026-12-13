import { createSocket } from 'node:dgram'
import { expect, test } from '@playwright/test'
import { decodeOscMessage, encodeOscMessage } from '../src/osc.ts'
import { launch } from './app.ts'

// Criterion 3: the main process sends /creamymusic/test over UDP to 127.0.0.1, and a listener here receives and
// decodes it byte for byte. B-110: the listener takes a free port from the OS rather than SuperCollider's 57120,
// so two desktop runs on one machine never compete for it; the target is whatever the caller passes.
test('the OSC bridge sends /creamymusic/test to a UDP listener on 127.0.0.1', async () => {
  const listener = createSocket('udp4')
  const received = new Promise<Buffer>((resolve) => listener.once('message', resolve))
  await new Promise<void>((resolve, reject) => {
    listener.once('error', reject)
    listener.bind(0, '127.0.0.1', resolve)
  })
  const { port } = listener.address()
  const { page, close } = await launch()
  try {
    const message = { address: '/creamymusic/test', args: [440, 0.5, 'bd', true] }
    await page.evaluate(
      ([p, m]) => (window as unknown as { creamymusicDesktop: { osc: { send(t: unknown, m: unknown): Promise<void> } } })
        .creamymusicDesktop.osc.send({ host: '127.0.0.1', port: p }, m),
      [port, message] as const,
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
