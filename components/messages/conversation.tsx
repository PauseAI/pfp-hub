'use client'

import {
  createContext,
  use,
  useEffect,
  useLayoutEffect,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { read } from '@/app/messages/actions'
import { Icon } from '../icon'
import { Avatar } from './parts'

// What a pane of messages does in the browser, a conversation's or a thread's (the vault's
// project ",implement messaging in the hub", Spec 12, 13 and 25): the page renders it on the
// server, with every message, and this keeps beside it what a script alone can: where its New
// line stood when it opened, which stays there while it is open, though the page renders anew
// with every message; that it opens there, where that line would stand above what shows, and
// else at its end; how far the reader has read it, which it tells the hub (`read`); and the
// messages its box sent, shown at its end until the hub's answer has them. Without scripts the
// page opens at its end, with its New line as the server put it, and marks nothing read. What
// it reads of the page: the pane (`data-pane`), and in it what the server drew with an id and a
// moment (`data-id`, `data-at`), a message or the hub's line.

/** A message that its box sent and the hub has not answered yet (M 25). */
export type Pending = { key: string; text: string; files?: string[] }

type Shared = {
  /** Up to when the conversation counted as read as it opened: the New line's place (M 12). */
  since: number | null
  pending: Pending[]
  /** Shows a message that is being sent: as long as its sending lasts (`useOptimistic`). */
  add: (message: Pending) => void
  /** To its newest message: where the reader goes who sends one. */
  toEnd: () => void
}

const Shared = createContext<Shared>({ since: null, pending: [], add: () => {}, toEnd: () => {} })

/** For the box (composer.tsx). */
export function useConversation(): Shared {
  return use(Shared)
}

/** The pane that holds its messages (view.tsx): a conversation's, or a thread's. */
const panes = (frame: HTMLElement | null) =>
  frame?.parentElement?.querySelector<HTMLElement>('[data-pane]') ?? null

/** What stands in a pane with its moment: a message, the hub's line. */
const SHOWN = '[data-id][data-at]'

/**
 * Around a conversation's head, messages and box, once for each conversation (its page keys
 * it), or a thread's (`thread`), whose reading is the thread's. `readUpTo`: up to when it
 * counts as read for the reader, as the page was rendered, by the hub's clock; none where
 * nothing in it counts for them (M 4.2, 4.5), who mark nothing. `newest`: its newest message,
 * whose coming has it look again at what shows. `inline`: its messages stand in the page, which
 * scrolls, and not in a pane of their own (a task's discussion on its page): it scrolls nothing
 * itself, and what stands on the screen is what stands in the window.
 */
export function Conversation({
  readUpTo,
  newest,
  thread = false,
  inline = false,
  children,
}: {
  readUpTo: number | null
  newest: string | null
  thread?: boolean
  inline?: boolean
  children: ReactNode
}) {
  const [since] = useState(readUpTo)
  const [pending, add] = useOptimistic<Pending[], Pending>([], (list, message) => [
    ...list,
    message,
  ])
  const frame = useRef<HTMLSpanElement>(null)

  // Opens at its end, as the page is laid out (view.tsx), or at its New line, where that would
  // stand above what shows: the first message the reader has not read.
  useLayoutEffect(() => {
    const pane = inline ? null : panes(frame.current)
    const line = pane?.querySelector<HTMLElement>('[data-testid="new-line"]')
    if (!pane || !line) return
    if (line.getBoundingClientRect().top < pane.getBoundingClientRect().top) {
      pane.scrollTop += line.getBoundingClientRect().top - pane.getBoundingClientRect().top - 8
    }
    // As it opens: `inline` stays what it was.
  }, [inline])

  // A reader who scrolled up stays where they are as messages come below (M 25): the first
  // message that shows keeps its place. Chromium and Firefox keep it themselves (scroll
  // anchoring), and leave this nothing to do; WebKit, Safari's, does not, and a reader there
  // saw what they read jump up with every message (seen in all three, 2026-11-30). At the end,
  // the pane follows the newest message as it is laid out.
  const kept = useRef<{ id: string; top: number } | null>(null)
  useEffect(() => {
    const pane = inline ? null : panes(frame.current)
    if (!pane) return
    const note = () => {
      const top = pane.getBoundingClientRect().top
      const first = [...pane.querySelectorAll<HTMLElement>(SHOWN)].find(
        (message) => message.getBoundingClientRect().bottom > top,
      )
      kept.current =
        pane.scrollTop < -8 && first?.dataset.id
          ? { id: first.dataset.id, top: first.getBoundingClientRect().top - top }
          : null
    }
    pane.addEventListener('scroll', note, { passive: true })
    return () => pane.removeEventListener('scroll', note)
  }, [inline])
  useLayoutEffect(() => {
    const pane = panes(frame.current)
    const place = kept.current
    const message = place && pane?.querySelector<HTMLElement>(`[data-id="${CSS.escape(place.id)}"]`)
    if (!pane || !place || !message) return
    pane.scrollTop +=
      message.getBoundingClientRect().top - pane.getBoundingClientRect().top - place.top
  }, [newest])

  // How far it is read (M 12): up to the newest message that stands on the screen while the
  // page is in front, once that is later than what the hub has. Looked at anew as messages
  // come, as the reader scrolls, and as the page comes to the front.
  const marked = useRef(readUpTo ?? 0)
  useEffect(() => {
    marked.current = Math.max(marked.current, readUpTo ?? 0)
  }, [readUpTo])
  // Whether the page has said once what was read here: after that, of a conversation, the page
  // need not render again for it (app/messages/actions.ts, `read`).
  const told = useRef(false)
  useEffect(() => {
    const pane = panes(frame.current)
    if (readUpTo === null || !pane) return
    const shows = new Map<HTMLElement, boolean>()
    let soon: number | undefined
    const look = () => {
      soon = undefined
      if (document.visibilityState !== 'visible') return
      // The messages stand in the order written: the last of those that show is the newest.
      const showing = [...pane.querySelectorAll<HTMLElement>(SHOWN)].filter((message) =>
        shows.get(message),
      )
      const newest = showing.at(-1)
      const at = Number(newest?.dataset.at)
      const id = newest?.dataset.id
      if (!id || !(at > marked.current)) return
      const before = marked.current
      marked.current = at
      read(id, thread, thread || !told.current).then(
        () => {
          told.current = true
        },
        () => {
          // Not noted: the next look tries again.
          if (marked.current === at) marked.current = before
        },
      )
    }
    const later = () => {
      soon ??= window.setTimeout(look, 300)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) shows.set(entry.target as HTMLElement, entry.isIntersecting)
        later()
      },
      // Inline, the window is what shows; and while its <details> is closed, nothing does.
      { root: inline ? null : pane },
    )
    for (const message of pane.querySelectorAll(SHOWN)) observer.observe(message)
    document.addEventListener('visibilitychange', later)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', later)
      window.clearTimeout(soon)
    }
  }, [readUpTo, newest, thread, inline])

  const toEnd = () => {
    const pane = inline ? null : panes(frame.current)
    // Laid out from its end (view.tsx), the pane is at its end at 0.
    if (pane) pane.scrollTop = 0
  }
  return (
    <Shared value={{ since, pending, add, toEnd }}>
      <span ref={frame} hidden />
      {children}
    </Shared>
  )
}

/**
 * Above a message by somebody else (`at`, its moment): the New line, where it is the first that
 * came after what was read as the conversation opened (`after`: the moment of the message by
 * somebody else before it, if any). `children`: its author and hour, where the message stands
 * without them, as one that follows its author's own does: below the line it needs them.
 */
export function NewLine({
  at,
  after,
  children,
}: {
  at: number
  after: number | null
  children?: ReactNode
}) {
  const { since } = use(Shared)
  if (since === null || at <= since || (after !== null && after > since)) return null
  return (
    <>
      <p
        className="my-1 flex items-center gap-3 px-4 text-[13px] font-extrabold text-red sm:px-5"
        data-testid="new-line"
      >
        <span className="h-px flex-1 bg-red" />
        New
      </p>
      {children}
    </>
  )
}

/**
 * A task's discussion on its page (view.tsx, `TaskDiscussion`): a `<details>` that stands open
 * where the page's address names it (`open`) and is the reader's from then on, so that a render
 * at an address that does not name it (a step ticked leads to the task's page) closes nothing.
 */
export function DiscussionBox({
  open,
  className,
  children,
}: {
  open: boolean
  className: string
  children: ReactNode
}) {
  const [opened] = useState(open)
  return (
    <details id="discussion" open={opened} className={className} data-testid="discussion">
      {children}
    </details>
  )
}

/** What the box sent and the hub has not answered yet, at the conversation's end, faded. */
export function PendingMessages({ name }: { name: string }) {
  const { pending } = use(Shared)
  return pending.map((message) => (
    <div
      key={message.key}
      className="flex gap-3 px-4 pt-2.5 pb-1 opacity-60 sm:px-5"
      data-testid="pending"
    >
      <div className="w-9 flex-none">
        <Avatar name={name} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-extrabold">{name}</p>
        {message.text && <p className="whitespace-pre-wrap">{message.text}</p>}
        {message.files?.map((file) => (
          <p key={file} className="flex items-center gap-1.5 text-muted">
            <Icon name="file" className="flex-none" />
            <span className="truncate">{file}</span>
          </p>
        ))}
      </div>
    </div>
  ))
}
