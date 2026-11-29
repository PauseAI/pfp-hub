'use client'

import Form from 'next/form'
import { useEffect, useRef, type ReactNode } from 'react'

/**
 * A form of filters that sends itself on every change (Simon, 2026-11-29: no Filter button):
 * Next's `Form` fetches its own address with the query anew, without reloading the page, in
 * place of the entry in the browser's history and where the page stood. Without a script it is
 * the plain form it renders, and the button that the page puts in a `<noscript>` sends it.
 */
export function FilterForm({
  action,
  className,
  testId,
  children,
}: {
  action: string
  className: string
  testId: string
  children: ReactNode
}) {
  return (
    <Form
      action={action}
      replace
      scroll={false}
      prefetch={false}
      className={className}
      data-testid={testId}
      onChange={(event) => event.currentTarget.requestSubmit()}
    >
      {children}
    </Form>
  )
}

/**
 * A drop-down of such a form (the map's people, "Interests"): a `<details>`, so it opens
 * without a script; with one, a click or the keyboard's focus beside it, or Escape, closes it,
 * and Escape gives the focus back to its summary (else it would be on nothing: what had it is
 * hidden). What it holds stays open while the form sends itself: one picks several without
 * opening it again. It drops below the form's row, at the row's right end: the form's
 * `className` has `relative`.
 */
export function FilterMenu({
  summary,
  className,
  testId,
  children,
}: {
  summary: ReactNode
  /** The summary's: what the drop-down looks like closed. */
  className: string
  testId: string
  children: ReactNode
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (event: Event) => {
      const details = menu.current
      if (!details?.open) return
      const escape = event instanceof KeyboardEvent
      if (escape ? event.key !== 'Escape' : details.contains(event.target as Node)) return
      const focused = details.contains(document.activeElement)
      details.open = false
      if (escape && focused) details.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('focusin', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('focusin', close)
      document.removeEventListener('keydown', close)
    }
  }, [])
  return (
    <details ref={menu} className="group/menu" data-testid={testId}>
      <summary
        className={`cursor-pointer list-none group-open/menu:border-ink [&::-webkit-details-marker]:hidden ${className}`}
      >
        {summary}
      </summary>
      {/* Below the form's row, at its right end: the form is what it is placed against. */}
      <div className="absolute top-full right-0 z-[2] mt-1.5 w-[280px] panel p-2 shadow-lg">
        {children}
      </div>
    </details>
  )
}
