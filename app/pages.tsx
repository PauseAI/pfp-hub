import type { ReactNode } from 'react'
import {
  askPage,
  at,
  emailPage,
  GET_STARTED as GET_STARTED_PAGE,
  groupPage,
  ME,
  messagesPage,
  PEOPLE as PEOPLE_PAGE,
  personPage,
  PROJECTS,
  stepPage,
  taskPage,
  TEAMS,
  THREADS,
} from '@/lib/links'
import { DigestEmailPage, UnreadEmailPage } from '@/screens/emails'
import { ASK_STEP, AskStepPage, GetStartedPage } from '@/screens/get-started'
import { GroupPage } from '@/screens/group'
import { ProjectsPage, TeamsPage } from '@/screens/lists'
import { MessagesScreen } from '@/screens/messages'
import { PeoplePage, ProfilePage } from '@/screens/people'
import { TaskPage } from '@/screens/task'
import {
  askable,
  digestEmail,
  GET_STARTED,
  GROUPS,
  PEOPLE,
  person,
  RALLY_TASKS,
  STATE_IDS,
  unreadEmail,
  viewOf,
  type PersonId,
  type StateId,
} from '@/world'

// Every page of the prototype (README, Addresses). A page's address is /<state>/<page>/, and
// `pagesOf` says for one state which pages it has and what stands there. From this table come
// the route (app/[state]/[[...page]]), the switch of states in the prototype's bar and the
// list that scripts/check.py walks: a page that is added here is in all three.

type Pages = Record<string, () => ReactNode>

/** The pages of a state, by their address within it; '' is the state's own address. */
export function pagesOf(state: StateId): Pages {
  const view = viewOf(state)
  const me = view.me.id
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
  // "Ask a question" about a team or project one is not in (Spec 15).
  for (const group of askable(me)) add(askPage(group))

  // The pages around Messages, each with what messaging adds to it (Spec 15–18).
  pages[PROJECTS] = () => ProjectsPage({ view })
  pages[TEAMS] = () => TeamsPage({ view })
  for (const group of GROUPS) pages[groupPage(group)] = () => GroupPage({ view, group })
  const rally = GROUPS.find((group) => group.slug === 'raleigh-rally')!
  for (const task of RALLY_TASKS) {
    pages[taskPage(rally.slug, task.slug)] = () => TaskPage({ view, group: rally, task })
  }
  pages[GET_STARTED_PAGE] = () => GetStartedPage({ view })
  pages[stepPage(ASK_STEP)] = () => AskStepPage({ view, step: GET_STARTED.steps[ASK_STEP - 1] })
  pages[PEOPLE_PAGE] = () => PeoplePage({ view })
  for (const id of Object.keys(PEOPLE) as PersonId[]) {
    pages[personPage(id, me)] = () => ProfilePage({ view, who: person(id) })
  }
  pages[ME] = () => ProfilePage({ view, who: view.me })

  // The two emails (Spec 13), for whoever got one.
  if (unreadEmail(view)) pages[emailPage('unread')] = () => UnreadEmailPage({ view })
  if (digestEmail(view)) pages[emailPage('digest')] = () => DigestEmailPage({ view })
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
