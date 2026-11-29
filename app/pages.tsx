import type { ReactNode } from 'react'
import { at, messagesPage, THREADS } from '@/lib/links'
import { MessagesScreen } from '@/screens/messages'
import { STATE_IDS, viewOf, type StateId } from '@/world'

// Every page of the prototype (README, Addresses). A page's address is /<state>/<page>/, and
// `pagesOf` says for one state which pages it has and what stands there. From this table come
// the route (app/[state]/[[...page]]), the switch of states in the prototype's bar and the
// list that scripts/check.py walks: a page that is added here is in all three.

type Pages = Record<string, () => ReactNode>

/** The pages of a state, by their address within it; '' is the state's own address. */
export function pagesOf(state: StateId): Pages {
  const view = viewOf(state)
  // Messages is one page in the browser (screens/messages.tsx): each of its addresses opens
  // it at that conversation or thread.
  const messages = (page: string) => () => MessagesScreen({ view, page })
  const pages: Pages = {
    '': messages(messagesPage()),
    [messagesPage()]: messages(messagesPage()),
  }
  const add = (page: string) => (pages[page] = messages(page))
  if (view.conversations.some((conversation) => conversation.kind !== 'dm')) {
    add(messagesPage(THREADS))
  }
  for (const conversation of view.conversations) {
    add(messagesPage(conversation.page))
    for (const message of conversation.messages) {
      if (conversation.kind !== 'dm' && !message.thread && !message.hub) {
        add(messagesPage(conversation.page, message.id))
      }
    }
  }
  return pages
}

/** Every page of every state, by state: what the prototype's bar switches between. */
export function pagesByState(): Record<StateId, string[]> {
  return Object.fromEntries(
    STATE_IDS.map((state) => [state, Object.keys(pagesOf(state))]),
  ) as Record<StateId, string[]>
}

/** Every address of the prototype, the site's root first. */
export function allAddresses(): string[] {
  return [
    '/',
    ...STATE_IDS.flatMap((state) => Object.keys(pagesOf(state)).map((page) => at(state, page))),
  ]
}
