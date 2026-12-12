import { useState } from 'react'
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu'
import { Section } from '../Section.tsx'

// Starts open so the menu surface shows in the specimen and its screenshots.
export function DropdownMenuSection() {
  const [open, setOpen] = useState(true)
  return (
    <Section id="dropdown-menu" title="DropdownMenu">
      <div style={{ minHeight: 190 }}>
        <DropdownMenu
          button={{ label: 'Track 1' }}
          isMenuOpen={open}
          onOpenChange={setOpen}
          items={[
            { label: 'Duplicate' },
            { label: 'Rename' },
            { type: 'divider' },
            { label: 'Delete track', variant: 'destructive' },
          ]}
        />
      </div>
    </Section>
  )
}
