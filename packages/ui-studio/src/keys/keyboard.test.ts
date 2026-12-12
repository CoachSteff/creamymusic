import { describe, expect, it } from 'vitest'
import { clampOctave, COMPUTER_KEYS, keyLabel, KEY_COUNT, lowestNote, parseMidi, pianoKeys } from './keyboard.ts'

describe('the keyboard model (B-078)', () => {
  it('shows two octaves and a C, labelled by note name', () => {
    const keys = pianoKeys(3)
    expect(keys).toHaveLength(KEY_COUNT)
    expect(keys[0]).toEqual({ note: 48, label: 'C3', black: false, white: 0 })
    expect(keys[1]).toMatchObject({ note: 49, label: 'C#3', black: true, white: 1 })
    expect(keys.at(-1)).toMatchObject({ note: 72, label: 'C5', black: false, white: 14 })
    expect(keys.filter((k) => !k.black)).toHaveLength(15)
    expect(keyLabel(60)).toBe('C4')
  })

  it('keeps the octave inside the MIDI range', () => {
    expect(clampOctave(-1)).toBe(0)
    expect(clampOctave(9)).toBe(7)
    expect(pianoKeys(7).at(-1)!.note).toBeLessThanOrEqual(127)
    expect(lowestNote(4)).toBe(60)
  })

  it('maps the A row onto one octave and a C', () => {
    expect(Object.keys(COMPUTER_KEYS).map((c) => c.slice(3)).join(' ')).toBe('A W S E D F T G Y H U J K')
    expect(Object.values(COMPUTER_KEYS)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })

  it('reads note-on and note-off, with velocity 0 as a note-off', () => {
    expect(parseMidi([0x90, 60, 100])).toEqual({ type: 'on', channel: 0, note: 60, velocity: 100 })
    expect(parseMidi([0x93, 64, 0])).toEqual({ type: 'off', channel: 3, note: 64, velocity: 0 })
    expect(parseMidi([0x81, 60, 64])).toEqual({ type: 'off', channel: 1, note: 60, velocity: 64 })
    expect(parseMidi([0xb0, 7, 100])).toBeUndefined()
    expect(parseMidi([0xf8])).toBeUndefined()
  })
})
