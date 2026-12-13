import { describe, expect, it } from 'vitest'
import { clampOctave, COMPUTER_KEYS, keyLabel, KEY_COUNT, localPedal, lowestNote, parseMidi, pianoKeys, SUSTAIN, Sustain } from './keyboard.ts'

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
    expect(parseMidi([0xe0, 0, 64])).toBeUndefined()
    expect(parseMidi([0xf8])).toBeUndefined()
  })
})

describe('the sustain pedal (B-125)', () => {
  it('reads a control change, the sustain pedal among them', () => {
    expect(parseMidi([0xb0, 64, 127])).toEqual({ type: 'cc', channel: 0, controller: SUSTAIN, value: 127 })
    expect(parseMidi([0xb2, 7, 100])).toEqual({ type: 'cc', channel: 2, controller: 7, value: 100 })
  })

  it('keeps a note let go of under the pedal sounding until the pedal lifts', () => {
    const s = new Sustain()
    expect(s.hold('midi:a:0:60')).toBe(false)
    s.pedal('midi:a:0:', true)
    expect(s.hold('midi:a:0:60')).toBe(true)
    expect(s.hold('midi:a:0:64')).toBe(true)
    expect(s.pedal('midi:a:0:', false).sort()).toEqual(['midi:a:0:60', 'midi:a:0:64'])
    expect(s.sustained.size).toBe(0)
    expect(s.hold('midi:a:0:60')).toBe(false)
  })

  it('leaves a note still held when the pedal lifts sounding, and lets it go when it is let go of', () => {
    const s = new Sustain()
    s.pedal('midi:a:0:', true)
    s.press('midi:a:0:60')
    expect(s.pedal('midi:a:0:', false)).toEqual([])
    expect(s.hold('midi:a:0:60')).toBe(false)
  })

  it('takes a sustained note pressed again back as held', () => {
    const s = new Sustain()
    s.pedal('midi:a:0:', true)
    s.hold('midi:a:0:60')
    s.press('midi:a:0:60')
    expect(s.sustained.has('midi:a:0:60')).toBe(false)
  })

  it('holds only the notes of its own input and channel', () => {
    const s = new Sustain()
    s.pedal('midi:a:1:', true)
    expect(s.hold('midi:a:10:60')).toBe(false)
    expect(s.hold('midi:b:1:60')).toBe(false)
    expect(s.hold('midi:a:1:60')).toBe(true)
    expect(s.pedal('midi:a:1:', true)).toEqual([])
    expect(s.pedal('midi:b:1:', false)).toEqual([])
  })

  it('lifts every pedal of an input that goes away, and Stop forgets what is sustained', () => {
    const s = new Sustain()
    s.pedal('midi:a:0:', true)
    s.pedal('midi:a:3:', true)
    s.hold('midi:a:0:60')
    s.hold('midi:a:3:62')
    expect(s.lift('midi:a:').sort()).toEqual(['midi:a:0:60', 'midi:a:3:62'])
    s.pedal('midi:a:0:', true)
    s.hold('midi:a:0:60')
    s.clear()
    expect(s.sustained.size).toBe(0)
    expect(s.hold('midi:a:0:62')).toBe(true)
  })
})

describe('the sustain key (B-160)', () => {
  it('holds notes let go of from a pointer, the A row and Space or Enter, until it lifts', () => {
    const s = new Sustain()
    expect(localPedal(s, true)).toEqual([])
    expect(s.hold('pointer:1')).toBe(true)
    expect(s.hold('key:KeyA')).toBe(true)
    expect(s.hold('button:Space')).toBe(true)
    expect(localPedal(s, false).sort()).toEqual(['button:Space', 'key:KeyA', 'pointer:1'])
    expect(s.sustained.size).toBe(0)
    expect(s.hold('key:KeyA')).toBe(false)
  })

  it('leaves a note still held when it lifts sounding, and a note pressed again is held again', () => {
    const s = new Sustain()
    localPedal(s, true)
    s.press('key:KeyD')
    s.hold('key:KeyA')
    s.press('key:KeyA')
    expect(localPedal(s, false)).toEqual([])
    expect(s.hold('key:KeyD')).toBe(false)
  })

  it('is apart from the MIDI pedals: neither holds the other\'s notes', () => {
    const s = new Sustain()
    localPedal(s, true)
    expect(s.hold('midi:a:0:60')).toBe(false)
    localPedal(s, false)
    s.pedal('midi:a:0:', true)
    expect(s.hold('key:KeyA')).toBe(false)
    expect(s.hold('pointer:1')).toBe(false)
    localPedal(s, true)
    s.hold('key:KeyA')
    expect(localPedal(s, false)).toEqual(['key:KeyA'])
    expect(s.hold('midi:a:0:62')).toBe(true)
  })

  it('Stop forgets what it sustains', () => {
    const s = new Sustain()
    localPedal(s, true)
    s.hold('pointer:3')
    s.clear()
    expect(localPedal(s, false)).toEqual([])
  })
})
