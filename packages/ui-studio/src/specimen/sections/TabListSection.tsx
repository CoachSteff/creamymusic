import { useState } from 'react'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { Section } from '../Section.tsx'

export function TabListSection({ theme }: { theme: string }) {
  const [tab, setTab] = useState('pattern')
  return (
    <Section id="tablist" title="TabList">
      <TabList value={tab} onChange={setTab} role="tablist" aria-label="Panels" hasDivider>
        <Tab value="pattern" label="Pattern" panelId={`${theme}-panel-${tab}`} />
        <Tab value="mixer" label="Mixer" panelId={`${theme}-panel-${tab}`} />
        <Tab value="samples" label="Samples" panelId={`${theme}-panel-${tab}`} />
      </TabList>
      <p className="specimen-note" role="tabpanel" id={`${theme}-panel-${tab}`}>
        Showing the {tab} panel.
      </p>
    </Section>
  )
}
