import { describe, expect, it } from 'vitest'
import { App, title } from './App.tsx'

describe('@creamymusic/ui-studio', () => {
  it('exports the App component and its title', () => {
    expect(typeof App).toBe('function')
    expect(title).toBe('Creamymusic')
  })
})
