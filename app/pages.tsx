import type { ReactNode } from 'react'
import { TABS, type Tab } from '@/components/hub-frame'
import { at } from '@/lib/links'
import { AcceptanceEmailPage } from '@/screens/acceptance-email'
import { ApplyPage } from '@/screens/apply'
import { BarePage } from '@/screens/bare'
import { WaitingPage } from '@/screens/waiting'
import { WelcomeEmailPage } from '@/screens/welcome-email'
import { STATE_IDS, viewOf, type StateId, type View } from '@/world'

// Every page of the prototype (README, Addresses). A page's address is /<state>/<page>/, and
// `pagesOf` says for one state which pages it has and what stands there. From this table come
// the route (app/[state]/[[...page]]), the switch of states in the prototype's bar and the
// list that scripts/check.py walks: a page that is added here is in all three.

type Pages = Record<string, () => ReactNode>

/** The pages of a state, by their address within it; '' is the state's own address. */
export function pagesOf(state: StateId): Pages {
  const view = viewOf(state)
  if (view.hub === 'signed-up') {
    return {
      '': () => <WelcomeEmailPage view={view} />,
      apply: () => <ApplyPage view={view} />,
    }
  }
  if (view.hub === 'applied') return { '': () => <WaitingPage view={view} /> }
  return {
    // Where the stage begins: the email that says so, or, some weeks in, the page the hub opens on.
    '': view.days === 0 ? () => <AcceptanceEmailPage view={view} /> : tab(view, 'projects'),
    projects: tab(view, 'projects'),
    resources: tab(view, 'resources'),
    teams: tab(view, 'teams'),
    people: tab(view, 'people'),
    me: () => <BarePage view={view} title={view.me.name} />,
  }
}

// Until its page is built.
function tab(view: View, name: Tab) {
  return function Bare() {
    return <BarePage view={view} tab={name} title={TABS[name]} />
  }
}

/**
 * Where the bar's switch leads from `page`: to the same page in the other state where that
 * state has it, else to the other state's own address.
 */
export function switchTo(state: StateId, page: string): string {
  return Object.hasOwn(pagesOf(state), page) ? at(state, page) : at(state)
}

/** Every address of the prototype, the site's root first. */
export function allAddresses(): string[] {
  return [
    '/',
    ...STATE_IDS.flatMap((state) => Object.keys(pagesOf(state)).map((page) => at(state, page))),
  ]
}
