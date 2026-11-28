'use client'

import { useState, type ReactNode } from 'react'
import { PageHead } from '@/components/ui'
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
 * first time it is opened, then kept, so switching back keeps what was typed and uploaded. Each
 * draws the page's head, whose call to action is its main download, with the choice of mode below.
 */
export function MaterialsMaker() {
  const fonts = useFonts()
  const [mode, setMode] = useState<Mode>('single')
  const [opened, setOpened] = useState<Mode[]>(['single'])
  const head = (action: ReactNode) => (
    <>
      <PageHead eyebrow="Tool" title="Materials maker" action={action} />
      <div className="mb-6">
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
      </div>
      {fonts === 'failed' && (
        <div className="mb-6">
          <Status>Could not load the fonts. Reload the page to try again.</Status>
        </div>
      )}
    </>
  )
  // The mode that is hidden draws no head: the page has one.
  const none = () => null
  return (
    <>
      <div hidden={mode !== 'single'}>
        <DesignStudio fontsReady={fonts === 'ready'} head={mode === 'single' ? head : none} />
      </div>
      {opened.includes('cards') && (
        <div hidden={mode !== 'cards'}>
          <CardStudio fontsReady={fonts === 'ready'} head={mode === 'cards' ? head : none} />
        </div>
      )}
    </>
  )
}
