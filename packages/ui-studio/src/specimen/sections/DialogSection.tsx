import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { Section } from '../Section.tsx'

// isInline renders the dialog in place, so each theme shows its own.
export function DialogSection() {
  const [open, setOpen] = useState(true)
  return (
    <Section id="dialog" title="Dialog">
      {open ? (
        <Dialog isInline isOpen={open} onOpenChange={setOpen} width="100%">
          <DialogHeader title="Export pattern" subtitle="Render the first 8 cycles to a WAV file." onOpenChange={setOpen} />
          <div className="specimen-row" style={{ justifyContent: 'flex-end', paddingTop: 12 }}>
            <Button label="Cancel" variant="secondary" onClick={() => setOpen(false)} />
            <Button label="Export" variant="primary" onClick={() => setOpen(false)} />
          </div>
        </Dialog>
      ) : (
        <Button label="Open dialog" onClick={() => setOpen(true)} />
      )}
    </Section>
  )
}
