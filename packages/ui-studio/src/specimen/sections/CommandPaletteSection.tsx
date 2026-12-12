import { useState } from 'react'
import { CommandPalette } from '@astryxdesign/core/CommandPalette'
import { createStaticSource } from '@astryxdesign/core/Typeahead'
import { Button } from '@astryxdesign/core/Button'
import { Section } from '../Section.tsx'

const commands = createStaticSource([
  { id: 'play', label: 'Play' },
  { id: 'stop', label: 'Stop' },
  { id: 'new-track', label: 'New track' },
  { id: 'export', label: 'Export to WAV' },
  { id: 'theme', label: 'Switch to stage-dark' },
])

export function CommandPaletteSection({ theme }: { theme: string }) {
  const [open, setOpen] = useState(true)
  return (
    <Section id="command-palette" title="CommandPalette">
      {open ? (
        <CommandPalette
          isInline
          isOpen={open}
          onOpenChange={setOpen}
          searchSource={commands}
          label={`Commands (${theme})`}
          width="100%"
          maxHeight={320}
        />
      ) : (
        <Button label="Open command palette" onClick={() => setOpen(true)} />
      )}
    </Section>
  )
}
