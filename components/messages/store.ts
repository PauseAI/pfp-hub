'use client'

import { useMemo, useSyncExternalStore } from 'react'
import {
  NOW,
  type Conversation,
  type Message,
  type Notify,
  type Person,
  type Reaction,
  type StateId,
  type View,
} from '@/world'

// What a state's person has sent, changed, read and set since the page was loaded (Spec 3):
// kept in the browser's memory per state, so that Messages, the count beside its tab, a
// channel on its team's or project's page, a task's discussion and the profile's settings show
// the same, from page to page. A reload forgets it.

type Kept = {
  messages: Message[]
  /** The time up to which the person has read each conversation and thread. */
  seen: Record<string, string>
  notify: Record<string, Notify>
}

const kept = new Map<StateId, Kept>()
const listeners = new Set<() => void>()
let sent = 0

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export type Messaging = {
  me: Person
  /** The conversations as they stand now. */
  conversations: Conversation[]
  seen: Record<string, string>
  send: (conversation: Conversation, text: string, extra?: Partial<Message>) => void
  react: (message: Message, reaction: Reaction) => void
  edit: (message: Message, text: string) => void
  /** Deletes a message, and with a thread's first message its replies. */
  remove: (message: Message) => void
  setNotify: (conversation: Conversation, notify: Notify) => void
  /** The person has read these conversations or threads (a thread by its first message's id). */
  read: (keys: string[]) => void
}

/** What the pieces of Messages can do: change what is kept, and lead somewhere. */
export type Actions = Omit<Messaging, 'me' | 'conversations' | 'seen' | 'read'> & {
  report: () => void
  /** Opens a page of Messages. */
  go: (page: string) => void
  /** The address of a page of Messages, for a link that `go` opens. */
  href: (page: string) => string
  back: (fallback: string) => void
  /** The address of a page around Messages, for a link. */
  link: (page: string) => string
}

export function useMessaging(view: View): Messaging {
  const first = useMemo<Kept>(
    () => ({
      messages: view.conversations.flatMap((conversation) => conversation.messages),
      seen: view.seen,
      notify: Object.fromEntries(view.conversations.map((each) => [each.id, each.notify])),
    }),
    [view],
  )
  const now = useSyncExternalStore(
    subscribe,
    () => kept.get(view.state) ?? first,
    () => first,
  )
  const conversations = useMemo(
    () =>
      view.conversations.map((conversation) => ({
        ...conversation,
        notify: now.notify[conversation.id],
        messages: now.messages.filter((message) => message.conv === conversation.id),
      })),
    [view.conversations, now],
  )
  const change = (next: (before: Kept) => Partial<Kept>) => {
    const before = kept.get(view.state) ?? first
    kept.set(view.state, { ...before, ...next(before) })
    for (const listener of listeners) listener()
  }
  const me = view.me.id
  return {
    me: view.me,
    conversations,
    seen: now.seen,
    send(conversation, text, extra) {
      sent += 1
      const message = { id: `sent-${sent}`, conv: conversation.id, by: me, at: NOW, text, ...extra }
      change(({ messages }) => ({ messages: [...messages, message] }))
    },
    react(message, reaction) {
      change(({ messages }) => ({
        messages: messages.map((each) => {
          if (each.id !== message.id) return each
          const who = each.reactions?.[reaction] ?? []
          const next = who.includes(me) ? who.filter((id) => id !== me) : [...who, me]
          return { ...each, reactions: { ...each.reactions, [reaction]: next } }
        }),
      }))
    },
    edit(message, text) {
      change(({ messages }) => ({
        messages: messages.map((each) =>
          each.id === message.id ? { ...each, text, edited: true as const } : each,
        ),
      }))
    },
    remove(message) {
      change(({ messages }) => ({
        messages: messages.filter((each) => each.id !== message.id && each.thread !== message.id),
      }))
    },
    setNotify(conversation, notify) {
      change((before) => ({ notify: { ...before.notify, [conversation.id]: notify } }))
    },
    read(keys) {
      change((before) => ({
        seen: { ...before.seen, ...Object.fromEntries(keys.map((key) => [key, NOW])) },
      }))
    },
  }
}
