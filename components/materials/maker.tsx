'use client'

import { useState } from 'react'
import { CardStudio } from './card-studio'
import { DesignStudio } from './design-studio'
import { Chips, Status, useFonts } from './parts'

const MODES = [
  { id: 'single', label: 'Single image' },
  { id: 'cards', label: 'Business cards' },
] as const
type Mode = (typeof MODES)[number]['id']

/**
 * The materials maker (README, Materials): PauseAI's, by Harry Turnbull, for People for a Pause.
 * A client component, since it draws in the browser (CLAUDE.md, Layout). Each mode is set up the
 * first time it is opened, then kept, so switching back keeps what was typed and uploaded.
 */
export function MaterialsMaker() {
  const fonts = useFonts()
  const [mode, setMode] = useState<Mode>('single')
  const [opened, setOpened] = useState<Mode[]>(['single'])
  return (
    <div className="flex flex-col gap-6">
      <Chips
        name="mode"
        legend="What to make"
        options={MODES}
        value={mode}
        onChange={(next) => {
          setMode(next)
          setOpened((all) => (all.includes(next) ? all : [...all, next]))
        }}
      />
      {fonts === 'failed' && (
        <Status>Could not load the fonts. Reload the page to try again.</Status>
      )}
      <div hidden={mode !== 'single'}>
        <DesignStudio fontsReady={fonts === 'ready'} />
      </div>
      {opened.includes('cards') && (
        <div hidden={mode !== 'cards'}>
          <CardStudio fontsReady={fonts === 'ready'} />
        </div>
      )}
    </div>
  )
}
