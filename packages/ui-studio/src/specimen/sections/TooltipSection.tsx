import { Button } from '@astryxdesign/core/Button'
import { Tooltip } from '@astryxdesign/core/Tooltip'
import { Section } from '../Section.tsx'

// Held open so the tooltip shows in the specimen and its screenshots.
export function TooltipSection() {
  return (
    <Section id="tooltip" title="Tooltip">
      <div style={{ paddingTop: 48 }}>
        <Tooltip content="Start playback (Space)" isOpen placement="above" alignment="start">
          <Button label="Play" variant="primary" />
        </Tooltip>
      </div>
    </Section>
  )
}
