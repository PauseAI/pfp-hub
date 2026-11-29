'use client'

import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { at, BASE_PATH, messagesPage, THREADS } from '@/lib/links'
import {
  isUnread,
  NOW,
  PFP_TEAM,
  type Conversation,
  type Message,
  type Notify,
  type Reaction,
  type View,
} from '@/world'
import { Conversation as ConversationPane, Placeholder, ThreadPane } from './conversation'
import { ConversationList, EmptyMessages, ThreadsPane } from './lists'
import { Toast } from './parts'
import { setUnreadCount } from './unread'

/** What Messages shows at an address below `messages/`. */
type Route =
  | { screen: 'list' }
  | { screen: 'threads' }
  | { screen: 'conversation'; conversation: Conversation; thread: string | null }

function routeOf(page: string, conversations: Conversation[]): Route {
  const rest = page.split('/').slice(1)
  if (rest[0] === THREADS) return { screen: 'threads' }
  const dm = rest[0] === 'dm'
  const key = dm ? `dm/${rest[1]}` : rest[0]
  const conversation = conversations.find((each) => each.page === key)
  if (!conversation) return { screen: 'list' }
  return { screen: 'conversation', conversation, thread: dm ? null : (rest[1] ?? null) }
}

/** What the member can do to the messages here, kept until a reload (Spec 3). */
export type Actions = {
  send: (conversation: Conversation, text: string, extra?: Partial<Message>) => void
  react: (message: Message, reaction: Reaction) => void
  edit: (message: Message, text: string) => void
  remove: (message: Message) => void
  report: () => void
  go: (page: string) => void
  /** The address of a page of Messages, for a link that `go` opens. */
  href: (page: string) => string
  back: (fallback: string) => void
  setNotify: (conversation: Conversation, notify: Notify) => void
  /** A link to a page around Messages where the prototype has it, else null. */
  link: (page: string) => string | null
}

export function MessagesApp({
  view,
  start,
  pages,
}: {
  view: View
  start: string
  pages: string[]
}) {
  const me = view.me.id
  const pathname = usePathname()
  const page = pathname.startsWith(`/${view.state}/`)
    ? pathname.split('/').slice(2).filter(Boolean).join('/') || 'messages'
    : start
  const [messages, setMessages] = useState<Message[]>(() =>
    view.conversations.flatMap((conversation) => conversation.messages),
  )
  const [seen, setSeen] = useState(view.seen)
  const [notify, setNotifyState] = useState<Record<string, Notify>>(() =>
    Object.fromEntries(view.conversations.map((each) => [each.id, each.notify])),
  )
  const [toast, setToast] = useState<string | null>(null)
  const hideToast = useCallback(() => setToast(null), [])
  const [count, setCount] = useState(0)
  // How deep the member has gone within Messages: the phone's back goes back where it can.
  const depth = useRef(0)

  // The conversations as they stand now: with what was sent, changed and deleted.
  const conversations = useMemo(
    () =>
      view.conversations.map((conversation) => ({
        ...conversation,
        notify: notify[conversation.id],
        messages: messages.filter((message) => message.conv === conversation.id),
      })),
    [view.conversations, messages, notify],
  )
  const route = routeOf(page, conversations)
  const open = route.screen === 'conversation' ? route.conversation : null
  const thread = route.screen === 'conversation' ? route.thread : null

  // What the member had read when they opened a conversation: its "New" line stands there.
  const [newSince, setNewSince] = useState<Record<string, string | undefined>>({})
  useEffect(() => {
    const keys = [open?.id, thread].filter((key): key is string => !!key)
    if (keys.length === 0 || keys.every((key) => !seen[key] || seen[key] >= NOW)) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading is an effect of looking
    setNewSince((before) => ({
      ...before,
      ...Object.fromEntries(keys.filter((key) => !(key in before)).map((key) => [key, seen[key]])),
    }))
    setSeen((before) => ({ ...before, ...Object.fromEntries(keys.map((key) => [key, NOW])) }))
  }, [open?.id, thread, seen])

  const unread = conversations.filter((conversation) => isUnread(conversation, seen, me)).length
  useEffect(() => setUnreadCount(unread), [unread])

  const actions: Actions = {
    send(conversation, text, extra) {
      setCount((n) => n + 1)
      setMessages((before) => [
        ...before,
        {
          id: `sent-${count}`,
          conv: conversation.id,
          by: me,
          at: NOW,
          text,
          // A DM begun from "Ask a question" starts with its card (Spec 15).
          card:
            conversation.card && conversation.messages.length === 0 ? conversation.card : undefined,
          ...extra,
        },
      ])
    },
    react(message, reaction) {
      setMessages((before) =>
        before.map((each) => {
          if (each.id !== message.id) return each
          const who = each.reactions?.[reaction] ?? []
          const next = who.includes(me) ? who.filter((id) => id !== me) : [...who, me]
          return { ...each, reactions: { ...each.reactions, [reaction]: next } }
        }),
      )
    },
    edit(message, text) {
      setMessages((before) =>
        before.map((each) => (each.id === message.id ? { ...each, text, edited: true } : each)),
      )
    },
    remove(message) {
      setMessages((before) =>
        before.filter((each) => each.id !== message.id && each.thread !== message.id),
      )
      if (thread === message.id && open) actions.go(messagesPage(open.page))
      setToast('Message deleted.')
    },
    report() {
      setToast('Reported to PFP’s admins.')
    },
    go(next) {
      depth.current += 1
      window.history.pushState(null, '', BASE_PATH + at(view.state, next))
    },
    back(fallback) {
      if (depth.current > 0) {
        depth.current -= 1
        window.history.back()
      } else {
        window.history.replaceState(null, '', BASE_PATH + at(view.state, fallback))
      }
    },
    setNotify(conversation, value) {
      setNotifyState((before) => ({ ...before, [conversation.id]: value }))
    },
    href: (target) => BASE_PATH + at(view.state, target),
    link: (target) => (pages.includes(target) ? at(view.state, target) : null),
  }

  // The list: the conversations that have a message, and the one open.
  const listed = conversations.filter(
    (conversation) =>
      conversation.kind !== 'dm' || conversation.messages.length > 0 || conversation === open,
  )
  const nothing = listed.length === 0
  const pfpTeam = conversations.find((each) => each.other?.id === PFP_TEAM)!

  const phoneShows = thread ? 'thread' : route.screen === 'list' ? 'list' : 'middle'
  return (
    <div className="flex min-h-0 w-full flex-1 border-line bg-paper lg:border-x">
      <aside
        className={`${phoneShows === 'list' ? 'flex' : 'hidden'} ${nothing ? '' : 'lg:flex'} min-h-0 w-full flex-col overflow-y-auto border-line bg-paper-2 lg:w-[310px] lg:flex-none lg:border-r`}
        data-testid="conversation-list"
      >
        {nothing ? (
          <EmptyMessages pfpTeam={pfpTeam} actions={actions} />
        ) : (
          <ConversationList
            conversations={listed}
            all={conversations}
            open={route.screen === 'threads' ? THREADS : (open?.id ?? null)}
            seen={seen}
            me={me}
            actions={actions}
          />
        )}
      </aside>
      <section
        className={`${phoneShows === 'middle' ? 'flex' : 'hidden'} min-h-0 min-w-0 flex-1 flex-col lg:flex`}
      >
        {open ? (
          <ConversationPane
            key={open.id}
            conversation={open}
            me={view.me}
            seen={seen}
            newSince={newSince[open.id]}
            actions={actions}
          />
        ) : route.screen === 'threads' ? (
          <ThreadsPane conversations={conversations} seen={seen} me={me} actions={actions} />
        ) : nothing ? (
          <div className="hidden min-h-0 flex-1 overflow-y-auto lg:block">
            <EmptyMessages pfpTeam={pfpTeam} actions={actions} wide />
          </div>
        ) : (
          <Placeholder />
        )}
      </section>
      {open && thread && (
        <aside className="flex min-h-0 w-full flex-col border-line lg:w-[390px] lg:flex-none lg:border-l">
          <ThreadPane
            key={thread}
            conversation={open}
            root={thread}
            me={view.me}
            newSince={newSince[thread]}
            actions={actions}
          />
        </aside>
      )}
      {toast && <Toast text={toast} done={hideToast} />}
    </div>
  )
}
