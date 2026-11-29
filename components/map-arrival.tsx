'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'

// What the map's panel does when a selection changes it, or "Show 50 more" its people (the
// vault's task "add a events and groups map"; the review of 2026-11-29, Not fixed, 3 and 10).
// The page below /map is mounted anew for every selection (Next keys it by the path), so the
// link that was clicked or entered is gone with the old page, and the keyboard's focus with
// it: the next Tab started at the top bar again. And while the next page is on its way, the
// map has already zoomed there, but the panel still says the old selection.

/** Whether an address is a view of the map. */
const isView = (path: string) => path === '/map' || path.startsWith('/map/')

/**
 * The panel's frame. While a click's page is on its way it is dimmed (after a fifth of a
 * second: a page that comes at once changes nothing), which says that what it shows is the
 * selection before. `path` is the view it shows: the next view's panel is another one.
 */
export function PanelFrame({
  path,
  className,
  children,
}: {
  path: string
  className: string
  children: ReactNode
}) {
  // The view that was left by a click, while the next one is on its way.
  const [left, setLeft] = useState<string | null>(null)
  useEffect(() => {
    const leave = (event: MouseEvent) => {
      // As Next's own links: a plain click with the main button, on a link of this window.
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return
      }
      const link = (event.target as Element).closest?.('a')
      const [href, target] = [link?.getAttribute('href'), link?.getAttribute('target')]
      if (!href || (target && target !== '_self')) return
      const to = new URL(href, location.href)
      // Another view of the map: the switch and "Show 50 more" stay in this one.
      if (to.origin !== location.origin || !isView(to.pathname)) return
      if (to.pathname !== location.pathname) setLeft(location.pathname)
    }
    document.addEventListener('click', leave)
    return () => document.removeEventListener('click', leave)
  }, [])
  const leaving = left === path
  return (
    <aside
      className={`${className} ${leaving ? 'opacity-50 transition-opacity delay-200 duration-200' : ''}`}
      aria-busy={leaving || undefined}
      data-testid="map-panel"
    >
      {children}
    </aside>
  )
}

/**
 * The view that the panel last showed in this browser, and how many panels are on the page
 * (one, or for a moment none or two): forgotten once the map is left.
 */
const shown = { path: null as string | null, mounted: 0 }

/**
 * The panel's title. It takes the keyboard's focus when a selection has replaced the page and
 * what had the focus is gone, so that Tab goes on in the panel and a screen reader says where
 * the map now is; the page does not scroll for it. "Skip the map" leads here too (its `id`).
 * Nothing moves on the first page of a visit, or where the focus is somewhere still: the
 * filters, the switch and "Show 50 more" keep the page.
 */
export function PanelTitle({
  path,
  className,
  children,
}: {
  path: string
  className: string
  children: ReactNode
}) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    shown.mounted++
    const lost = !document.activeElement || document.activeElement === document.body
    if (shown.path !== null && shown.path !== path && lost) {
      title.current?.focus({ preventScroll: true })
    }
    shown.path = path
    return () => {
      shown.mounted--
      // After the next view's panel has had its turn.
      setTimeout(() => {
        if (shown.mounted === 0) shown.path = null
      })
    }
  }, [path])
  return (
    <h1 ref={title} id="map-title" tabIndex={-1} className={className}>
      {children}
    </h1>
  )
}

/**
 * The panel's people, as a list (Spec, People, 4). "Show 50 more" adds its rows where the link
 * stood, and the focus goes to the first of them: the link itself is then below them, or gone
 * with the last ones, and the keyboard's focus with it. The page does not scroll for it.
 * `shown`: how many rows the address asks for.
 */
export function PeopleRows({
  shown,
  className,
  children,
}: {
  shown: number
  className: string
  children: ReactNode
}) {
  const list = useRef<HTMLUListElement>(null)
  const before = useRef(shown)
  useEffect(() => {
    if (shown > before.current) {
      const first = list.current?.children[before.current]?.querySelector('a')
      first?.focus({ preventScroll: true })
    }
    before.current = shown
  }, [shown])
  return (
    <ul ref={list} className={className}>
      {children}
    </ul>
  )
}
