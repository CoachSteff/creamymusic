// Sends OSC messages as UDP datagrams from the main process (ADR-002, ADR-005).

import { createSocket, type Socket } from 'node:dgram'
import { isIP } from 'node:net'
import type { OscMessage } from '@creamymusic/platform'
import { encodeOscMessage } from './osc.ts'

export interface OscTarget {
  host: string
  port: number
}

export function checkTarget(target: unknown): OscTarget {
  const t = target as Partial<OscTarget> | null
  if (!t || typeof t.host !== 'string' || (t.host !== 'localhost' && isIP(t.host) === 0)) {
    throw new Error('OSC target host must be an IP address or localhost')
  }
  if (typeof t.port !== 'number' || !Number.isInteger(t.port) || t.port < 1 || t.port > 65535) {
    throw new Error('OSC target port must be an integer from 1 to 65535')
  }
  return { host: t.host, port: t.port }
}

export class OscBridge {
  private sockets: { udp4?: Socket; udp6?: Socket } = {}

  private socket(type: 'udp4' | 'udp6') {
    return (this.sockets[type] ??= createSocket(type).unref())
  }

  send(target: OscTarget, message: OscMessage): Promise<void> {
    const { host, port } = checkTarget(target)
    const packet = encodeOscMessage(message)
    const socket = this.socket(isIP(host) === 6 ? 'udp6' : 'udp4')
    return new Promise((resolve, reject) => {
      socket.send(packet, port, host === 'localhost' ? '127.0.0.1' : host, (err) => (err ? reject(err) : resolve()))
    })
  }

  close() {
    for (const s of Object.values(this.sockets)) s?.close()
    this.sockets = {}
  }
}
