// Every canvas view, in the order of the control and of Cmd/Ctrl+1..9 (B-076). A new view is one entry here.
// The ids of the step grid, piano roll, arpeggiator and keyboard are also their docked tool panel keys (B-017).

import { ArpPanel } from '../arp/ArpPanel.tsx'
import { ArrangeView } from '../arrange/ArrangeView.tsx'
import { StepGrid } from '../grid/StepGrid.tsx'
import { KeysPanel } from '../keys/KeysPanel.tsx'
import { PianoRoll } from '../roll/PianoRoll.tsx'
import type { ViewEntry } from './views.ts'

export const views: ViewEntry[] = [
  { id: 'code', label: 'Code', component: null, built: true },
  { id: 'arrangement', label: 'Arrange', component: ArrangeView, built: true }, // B-035
  { id: 'grid', label: 'Step grid', component: StepGrid, built: true },
  { id: 'pianoRoll', label: 'Piano roll', component: PianoRoll, built: true },
  { id: 'arp', label: 'Arpeggiator', component: ArpPanel, built: true },
  { id: 'keys', label: 'Keyboard', component: KeysPanel, built: true },
  { id: 'tracker', label: 'Tracker', component: null, built: false }, // B-036
  { id: 'notation', label: 'Notation', component: null, built: false }, // B-037
]
