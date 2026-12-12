import { useState } from 'react'
import { Slider } from '@astryxdesign/core/Slider'
import { Section } from '../Section.tsx'

export function SliderSection() {
  const [volume, setVolume] = useState(72)
  const [send, setSend] = useState(40)
  return (
    <Section id="slider" title="Slider">
      <div className="specimen-row">
        <div style={{ flex: '1 1 12rem' }} data-testid="slider-horizontal">
          <Slider label="Volume" value={volume} onChange={setVolume} valueDisplay="text" />
        </div>
        <div data-testid="slider-vertical">
          <Slider label="Send A" value={send} onChange={setSend} orientation="vertical" valueDisplay="text" />
        </div>
      </div>
    </Section>
  )
}
