'use client'

import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { at, BASE_PATH, messagesPage, THREADS } from '@/lib/links'
import { NOW, PFP_TEAM, type Conversation, type View } from '@/world'
import { Conversation as ConversationPane, Placeholder, ThreadPane } from './conversation'
import { ConversationList, EmptyMessages, ThreadsPane } from './lists'
import { Toast } from './parts'
import { useMessaging, type Actions } from './store'

/** What Messages shows at an address below `messages/`. */
type Route =
  | { screen: 'list' }
  | { screen: 'threads' }
  | {
      screen: 'conversation'
      conversation: Conversation
      thread: string | null
      /** A DM opened from "Ask a question": the team or project asked about. */
      about: string | null
    }

function routeOf(page: string, conversations: Conversation[]): Route {
  const rest = page.split('/').slice(1)
  if (rest[0] === THREADS) return { screen: 'threads' }
  const dm = rest[0] === 'dm'
  const key = dm ? `dm/${rest[1]}` : rest[0]
  const conversation = conversations.find((each) => each.page === key)
  if (!conversation) return { screen: 'list' }
  return dm
    ? { screen: 'conversation', conversation, thread: null, about: rest[2] ?? null }
    : { screen: 'conversation', conversation, thread: rest[1] ?? null, about: null }
}

export function MessagesApp({ view, start }: { view: View; start: string }) {
  const me = view.me.id
  const pathname = usePathname()
  const page = pathname.startsWith(`/${view.state}/`)
    ? pathname.split('/').slice(2).filter(Boolean).join('/') || 'messages'
    : start
  const messaging = useMessaging(view)
  const { conversations, seen, read } = messaging
  const [toast, setToast] = useState<string | null>(null)
  const hideToast = useCallback(() => setToast(null), [])
  // How deep the member has gone within Messages: the phone's back goes back where it can.
  const depth = useRef(0)

  const route = routeOf(page, conversations)
  const thread = route.screen === 'conversation' ? route.thread : null
  // The conversation that is open. Opened from "Ask a question", it carries the card of what
  // is asked about until a message with it is sent (Spec 15).
  const open =
    route.screen === 'conversation'
      ? {
          ...route.conversation,
          card:
            route.about &&
            !route.conversation.messages.some(
              (message) => message.by === me && message.card === route.about,
            )
              ? route.about
              : null,
        }
      : null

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
    read(keys)
  }, [open?.id, thread, seen, read])

  const actions: Actions = {
    ...messaging,
    send(conversation, text, extra) {
      messaging.send(conversation, text, { card: conversation.card ?? undefined, ...extra })
    },
    remove(message) {
      messaging.remove(message)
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
    href: (target) => BASE_PATH + at(view.state, target),
    link: (target) => at(view.state, target),
  }

  // The list: the conversations that have a message, and the one open.
  const listed = conversations.filter(
    (conversation) =>
      conversation.kind !== 'dm' ||
      conversation.messages.length > 0 ||
      conversation.id === open?.id,
  )
  const nothing = listed.length === 0
  const pfpTeam = conversations.find((each) => each.other?.id === PFP_TEAM)!
  // In no team or project: what gets a channel, and "Ask the PFP team", stand in the list as
  // long as that lasts, a DM or not (Spec 18, 19).
  const noChannel = conversations.every((each) => each.kind === 'dm')

  const phoneShows = thread ? 'thread' : route.screen === 'list' ? 'list' : 'middle'
  return (
    <div className="flex min-h-0 w-full flex-1 border-line bg-paper lg:border-x">
      <aside
        className={`${phoneShows === 'list' ? 'flex' : 'hidden'} ${nothing ? 'lg:hidden' : 'lg:flex'} min-h-0 w-full flex-col overflow-y-auto border-line bg-paper-2 lg:w-[360px] lg:flex-none lg:border-r`}
        data-testid="conversation-list"
      >
        <ConversationList
          conversations={listed}
          all={conversations}
          open={route.screen === 'threads' ? THREADS : (open?.id ?? null)}
          seen={seen}
          me={me}
          actions={actions}
          empty={noChannel && <EmptyMessages pfpTeam={pfpTeam} actions={actions} />}
        />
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
          <div className="hidden min-h-0 flex-1 overflow-y-auto bg-paper-2 lg:block">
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
