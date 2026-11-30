'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'

// The signal (the vault's project ",implement messaging in the hub", Spec 24): while a page of
// Messages is open, it keeps one connection to the hub (app/api/messages/live), over which the
// hub says that something changed in what the page shows, never what. The page then asks for
// a fresh render (`router.refresh()`, which keeps what is typed, the place it is scrolled to
// and the focus). It also does so when its tab comes to the front, and, where something
// changed meanwhile, when the connection is back and when the page is returned to: the hub
// says so as a connection opens, from the moment the page was rendered at. It asks for a fresh
// render only while the hub is there: one that the network fails takes the page away, to the
// browser's own error page.

/** Fresh renders are this far apart at least: five messages in a second are two renders. */
const SPACING = 1000
/** A fresh render that has not come after this long is given up on: the next may go. */
const STUCK = 20_000
/** The hub says something every 20 seconds: a connection silent for longer than this is none. */
const QUIET = 50_000
/** A connection that ended is opened again after this long or up to twice that, twice as long with every try, up to `most`. */
const RETRY = { first: 500, most: 30_000 }
/** The hub is there while its last word is no older than this: one comes every 20 seconds. */
const THERE = 25_000
/** Asked whether it is there, the hub has this long to answer. */
const ANSWER_WITHIN = 5_000

/**
 * `open`: the conversation the page has open, by its address's id, if any. `renderedAt`: the
 * moment the page was rendered at, by the hub's clock.
 *
 * One fresh render at a time: the next is asked for once the one before stands on the screen
 * (`renderedAt` changes with every render, also with an action's). Each fresh render takes the
 * place of the one before it in the browser, so that renders asked for faster than they come (a
 * message every second, a slow phone) took each other's place before any came, and the page
 * showed nothing new, not what its reader did either, until the messages stopped (2026-11-30,
 * with a second of latency: a reaction 40 s late).
 */
export function LiveSignal({ open, renderedAt }: { open: string | null; renderedAt: number }) {
  const router = useRouter()
  const rendered = useRef(renderedAt)
  // When the fresh render that has not come yet was asked for, and whether another is owed.
  const asked = useRef<number | null>(null)
  const owed = useRef(false)
  const onShown = useRef(() => {})
  useEffect(() => {
    rendered.current = renderedAt
    asked.current = null
    if (owed.current) onShown.current()
  }, [renderedAt])

  useEffect(() => {
    let source: EventSource | null = null
    // The hub answered `gone`: this page gets no signal (signed out, or without messaging).
    let over = false
    let heard = Date.now()
    // When the hub was last heard from: it rendered this page a moment ago.
    let spoke = Date.now()
    // The tab came to the front while the hub could not be reached: its next word has the page
    // rendered anew.
    let wanted = false
    let tries = 0
    let again: number | undefined
    let last = 0
    let spaced: number | undefined

    const render = () => {
      spaced = undefined
      if (asked.current !== null && Date.now() - asked.current < STUCK) {
        owed.current = true
        return
      }
      owed.current = false
      last = Date.now()
      asked.current = last
      router.refresh()
    }
    const refresh = () => {
      // A tab in the back renders once it comes to the front (`front`), not with every message.
      if (document.visibilityState !== 'visible') return
      const wait = last + SPACING - Date.now()
      if (wait <= 0) render()
      else spaced ??= window.setTimeout(render, wait)
    }
    onShown.current = refresh

    const connect = () => {
      window.clearTimeout(again)
      again = undefined
      source?.close()
      if (over) return
      const query = new URLSearchParams({ since: String(rendered.current) })
      if (open) query.set('open', open)
      const opened = new EventSource(`/api/messages/live?${query}`)
      source = opened
      heard = Date.now()
      const word = () => {
        heard = Date.now()
        spoke = heard
        tries = 0
      }
      opened.addEventListener('beat', () => {
        word()
        if (!wanted) return
        wanted = false
        refresh()
      })
      opened.addEventListener('changed', () => {
        word()
        wanted = false
        refresh()
      })
      opened.addEventListener('gone', () => {
        over = true
        opened.close()
      })
      // It ended: the hub lets every connection go after ten minutes, a deploy cuts them all,
      // networks drop, and one too many of a person is answered with nothing. The browser's
      // own reconnecting gives up on some answers; this does not.
      opened.onerror = () => {
        opened.close()
        if (over || again) return
        // Up to twice as long, by chance: a deploy ends every page's connection at one moment,
        // and they should not all come back at one.
        const wait = Math.min(RETRY.most, RETRY.first * 2 ** tries) * (1 + Math.random())
        again = window.setTimeout(connect, wait)
        tries += 1
      }
    }

    const watch = window.setInterval(() => {
      if (!over && !again && Date.now() - heard > QUIET) connect()
    }, 10_000)
    // A fresh render that the network fails is no page that stays: Next then loads the address
    // anew, and without a network the browser shows its own error page in the conversation's
    // place (a phone that is taken out where it has no signal; seen 2026-11-30). So where the
    // hub has been silent, the page asks first whether it is there (its health check), and
    // renders anew once it answers; where it does not, the page stays as it is, and the hub's
    // next word over the connection has it rendered anew.
    const fresh = () => {
      if (Date.now() - spoke < THERE) return refresh()
      const asked = { cache: 'no-store', signal: AbortSignal.timeout(ANSWER_WITHIN) } as const
      void fetch('/api/health', asked).then(
        (answer) => {
          wanted = !answer.ok
          if (!answer.ok) return
          spoke = Date.now()
          refresh()
        },
        () => {
          wanted = true
        },
      )
    }
    const front = () => {
      if (document.visibilityState !== 'visible') return
      fresh()
      if (!again && Date.now() - heard > QUIET) connect()
    }
    // Shown again as the browser kept it (its back and forward): its connection is gone.
    const shown = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      fresh()
      connect()
    }

    connect()
    document.addEventListener('visibilitychange', front)
    window.addEventListener('pageshow', shown)
    window.addEventListener('online', connect)
    return () => {
      over = true
      source?.close()
      window.clearInterval(watch)
      window.clearTimeout(again)
      window.clearTimeout(spaced)
      document.removeEventListener('visibilitychange', front)
      window.removeEventListener('pageshow', shown)
      window.removeEventListener('online', connect)
    }
  }, [open, router])

  return null
}
