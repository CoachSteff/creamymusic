import { describe, expect, it } from 'vitest'
import { describeCapability, describeOffline } from './Capabilities.tsx'

// B-210: the About dialog says what this browser can do in plain words, never the platform's technical reasons.
const TECHNICAL = /cross-origin|UDP|buffers|AI model/i

describe('describeCapability', () => {
  it('says MIDI is ready, needs permission, was refused or is missing', () => {
    expect(describeCapability('midi', { status: 'available' })).toBe('Ready for keyboards and synths.')
    expect(describeCapability('midi', { status: 'permission-needed', reason: 'MIDI needs your permission; the browser asks when you connect' })).toMatch(/asks the first time/)
    expect(describeCapability('midi', { status: 'permission-needed', reason: 'MIDI permission was refused; allow it in the site settings' })).toMatch(/Allow MIDI for this site/)
    expect(describeCapability('midi', { status: 'unavailable', reason: 'MIDI unavailable in this browser' })).toBe('Not in this browser. The desktop app has it.')
  })

  it('never repeats a technical reason from the platform', () => {
    const reasons = [
      'OSC unavailable in this browser: web pages cannot send UDP. Use the desktop app or a local OSC bridge',
      'Shared memory needs a cross-origin isolated page; using copied buffers instead',
      'Browser storage is blocked, so projects and keys cannot be saved',
    ]
    for (const key of ['midi', 'serial', 'osc', 'storage', 'sharedMemory'] as const)
      for (const reason of reasons) {
        expect(describeCapability(key, { status: 'unavailable', reason })).not.toMatch(TECHNICAL)
        expect(describeCapability(key, { status: 'available' })).not.toMatch(TECHNICAL)
      }
    expect(describeCapability('osc', { status: 'unavailable', reason: reasons[0] })).toBe('Only in the desktop app.')
  })
})

describe('describeOffline', () => {
  it('follows the service worker on the web, and the desktop app always works offline', () => {
    expect(describeOffline('ready', 'https:')).toBe('Works without an internet connection.')
    expect(describeOffline('pending', 'https:')).toMatch(/once this first visit has loaded/)
    expect(describeOffline('failed', 'https:')).toBe('Needs an internet connection.')
    expect(describeOffline('unsupported', 'http:')).toBe('Needs an internet connection.')
    expect(describeOffline('unsupported', 'app:')).toBe('Works without an internet connection.')
  })
})
