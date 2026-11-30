'use client'

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { Icon } from '../icon'
import { TOOL } from './parts'

// A message's menu (the vault's project ",implement messaging in the hub", Spec 22 and 25; the
// prototype's Uncertain choices 18 and 28, its screens 5 and 12): ⋯ on the message's bar, and
// what it holds below, which the page renders on the server: the six reactions, Edit, Delete,
// "Message" its author. A `<details>`, which opens and whose forms send without scripts too,
// above its ⋯. With scripts it stands over the page beside its ⋯, inside the window, and closes
// as one of its items is picked, on a click elsewhere and on Escape. The focus then stands on its
// ⋯ again, or, where the message is deleted, in the box of its conversation (`afterPick`).

/**
 * Where a popup opens beside the element that opens it (the prototype's `placeBy`): below it, or
 * above it in the window's lower half; aligned with its right edge, or its left one in the
 * window's left half. `sheet`: on a phone, along the window's foot instead.
 */
export function placeBy(element: Element, sheet = false): CSSProperties {
  if (sheet && window.innerWidth < 640) return { left: 8, right: 8, bottom: 8 }
  const box = element.getBoundingClientRect()
  const side =
    box.left + box.width / 2 < window.innerWidth / 2
      ? { left: Math.max(8, box.left) }
      : { right: Math.max(8, window.innerWidth - box.right) }
  return box.bottom > window.innerHeight / 2
    ? { ...side, bottom: window.innerHeight - box.top + 4 }
    : { ...side, top: box.bottom + 4 }
}

/**
 * Where the focus goes once an item of a popup opened from `opener` is picked (a menu, the bell's
 * choices, the reaction picker), since the item goes from the page with the popup: back to the
 * opener, and where that goes too, as a deleted message's ⋯ does (`gone`), into the box of its
 * conversation, the pane's that holds it.
 */
export function afterPick(opener: HTMLElement | null, gone = false) {
  if (!opener) return
  if (!gone) {
    opener.focus({ preventScroll: true })
    return
  }
  const pane = opener.closest('[data-pane]')?.parentElement
  pane?.querySelector<HTMLElement>('[data-testid="composer-text"]')?.focus({ preventScroll: true })
}

const nothing = () => () => {}

/** Whether the page has scripts: false as the server renders it, true once React has it. */
export function useScripts(): boolean {
  return useSyncExternalStore(
    nothing,
    () => true,
    () => false,
  )
}

export function MessageMenu({ children }: { children: ReactNode }) {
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
      className="relative"
      onToggle={(event) => {
        const open = event.currentTarget
        const summary = open.querySelector('summary')
        setAt(open.open && summary ? placeBy(summary) : null)
      }}
      data-testid="message-menu"
    >
      <summary
        className={`${TOOL} list-none [&::-webkit-details-marker]:hidden`}
        aria-label="More"
        title="More"
      >
        <Icon name="more" />
      </summary>
      <div
        // With scripts over the page, beside its ⋯, inside the window. Without them above its ⋯,
        // within the pane, which is laid out from its end (view.tsx): what stands above its last
        // message can be scrolled to, and what stood below it could not.
        className={`z-30 w-[300px] max-w-[calc(100vw-16px)] panel py-2 shadow-xl ${at ? 'fixed' : 'absolute right-0 bottom-full mb-1'}`}
        style={at ?? undefined}
        onClick={(event) => {
          // An item picked closes it: a link that leads on, a button that sends its form, after
          // which the focus stands where it was opened from.
          const item = (event.target as Element).closest('a, button')
          const open = menu.current
          if (!item || !open) return
          open.open = false
          if (item.tagName === 'BUTTON') {
            afterPick(open.querySelector('summary'), item.matches('[data-testid="delete"]'))
          }
        }}
        data-testid="menu"
      >
        {children}
      </div>
    </details>
  )
}
