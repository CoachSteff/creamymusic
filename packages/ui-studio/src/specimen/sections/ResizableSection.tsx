import { ResizeHandle, useResizable } from '@astryxdesign/core/Resizable'
import { Section } from '../Section.tsx'

export function ResizableSection() {
  const resizable = useResizable({ defaultSize: 140, minSize: 80, maxSize: 260 })
  return (
    <Section id="resizable" title="Resizable">
      <div style={{ display: 'flex', height: 120, border: '1px solid var(--cm-border)', borderRadius: 10 }}>
        <div style={{ width: resizable.size, flexShrink: 0, padding: 12, background: 'var(--cm-bg-alt)' }}>
          <p className="specimen-note">Browser</p>
        </div>
        <ResizeHandle resizable={resizable} label="Resize the browser panel" hasDivider />
        <div style={{ flex: 1, padding: 12 }}>
          <p className="specimen-note">Editor</p>
        </div>
      </div>
    </Section>
  )
}
