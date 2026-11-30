'use client'

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icon } from '../icon'
import { afterPick, placeBy } from './menu'

// The bell in a conversation's head (the vault's project ",implement messaging in the hub", Spec
// 16; the prototype's components/messages/notify.tsx, its Uncertain choice 33 and screen 8):
// what opens below it is the reader's email setting of the conversation, each line's three
// choices, which the page renders on the server as the buttons of a form. A `<details>`, which
// opens and whose form sends without scripts too, below the bell; with scripts it stands over
// the page, inside the window, and closes as a choice is made, on a click elsewhere and on
// Escape.

export function EmailMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null)
  const [at, setAt] = useState<CSSProperties | null>(null)
  useEffect(() => {
    const close = (event: MouseEvent) => {
      const open = menu.current
      if (open?.open && !open.contains(event.target as Node)) open.open = false
    }
    const escape = (event: KeyboardEvent) => {
      const open = menu.current
      if (event.key !== 'Escape' || !open?.open) return
      open.open = false
      open.querySelector('summary')?.focus()
    }
    document.addEventListener('click', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('click', close)
      document.removeEventListener('keydown', escape)
    }
  }, [])
  return (
    <details
      ref={menu}
      className="relative flex-none"
      onToggle={(event) => {
        const open = event.currentTarget
        const summary = open.querySelector('summary')
        setAt(open.open && summary ? placeBy(summary) : null)
      }}
      data-testid="notify"
    >
      <summary
        className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-control border border-line-strong px-2.5 text-[15px] font-bold hover:border-ink [&::-webkit-details-marker]:hidden"
        aria-label="Email me about"
        title="Email me about"
      >
        <Icon name="bell" className="text-blue" />
        <Icon name="down" />
      </summary>
      <div
        className={`z-30 w-[300px] max-w-[calc(100vw-16px)] panel py-2 shadow-xl ${at ? 'fixed' : 'absolute top-full right-0 mt-1'}`}
        style={at ?? undefined}
        onClick={(event) => {
          // A choice made closes it: a button that sends its form; the focus is on the bell again.
          const open = menu.current
          if (!(event.target as Element).closest('button') || !open) return
          open.open = false
          afterPick(open.querySelector('summary'))
        }}
        data-testid="notify-menu"
      >
        {children}
      </div>
    </details>
  )
}
