import type { ComponentType } from 'react'
import type { ThemeId } from '../themes.ts'
import { ControlsSection } from '../ControlsSection.tsx'
import { SliderSection } from './SliderSection.tsx'
import { TabListSection } from './TabListSection.tsx'
import { DropdownMenuSection } from './DropdownMenuSection.tsx'
import { DialogSection } from './DialogSection.tsx'
import { TooltipSection } from './TooltipSection.tsx'
import { CommandPaletteSection } from './CommandPaletteSection.tsx'
import { ResizableSection } from './ResizableSection.tsx'

export type SectionProps = { theme: ThemeId; still: boolean }

// The specimen renders these in order, once per theme. A new section is one component and one line here.
export const sections: { id: string; Component: ComponentType<SectionProps> }[] = [
  { id: 'controls', Component: ControlsSection }, // B-016: knob, fader, meter
  { id: 'slider', Component: SliderSection },
  { id: 'tablist', Component: TabListSection },
  { id: 'dropdown-menu', Component: DropdownMenuSection },
  { id: 'dialog', Component: DialogSection },
  { id: 'tooltip', Component: TooltipSection },
  { id: 'command-palette', Component: CommandPaletteSection },
  { id: 'resizable', Component: ResizableSection },
]
