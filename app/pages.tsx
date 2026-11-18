import type { ReactNode } from 'react'
import { TABS, type Tab } from '@/components/hub-frame'
import { at, personPage, projectPage, stepPage, teamPage } from '@/lib/links'
import { AcceptanceEmailPage } from '@/screens/acceptance-email'
import { ApplyPage } from '@/screens/apply'
import { BarePage } from '@/screens/bare'
import { NewProjectPage } from '@/screens/new-project'
import { PeoplePage } from '@/screens/people'
import { ProfilePage } from '@/screens/profile'
import { ProjectPage } from '@/screens/project'
import { BrowseProjectsPage, PastProjectsPage, ProjectsPage } from '@/screens/projects'
import { ResourcesPage } from '@/screens/resources'
import { StepPage } from '@/screens/step'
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
  // The page the hub opens on.
  const projects = () => <ProjectsPage view={view} />
  return {
    // Where the stage begins: the email that says so, or, some weeks in, the hub itself.
    '': view.days === 0 ? () => <AcceptanceEmailPage view={view} /> : projects,
    projects,
    'projects/browse': () => <BrowseProjectsPage view={view} />,
    'projects/new': () => <NewProjectPage view={view} />,
    'projects/past': () => <PastProjectsPage view={view} />,
    // Every project the volunteer may see, and below a quest each of its steps.
    ...Object.fromEntries(
      view.projects.flatMap((project) => [
        [projectPage(project.slug), () => <ProjectPage view={view} project={project} />],
        ...project.steps.map((_, index) => [
          stepPage(project.slug, index + 1),
          () => <StepPage view={view} project={project} index={index} />,
        ]),
      ]),
    ),
    resources: () => <ResourcesPage view={view} />,
    teams: bare(view, 'teams'),
    // Where a project's team and the people in it lead: a team's page, a profile.
    ...Object.fromEntries(
      view.teams.map((team) => [teamPage(team.slug), bare(view, 'teams', team.name)]),
    ),
    people: () => <PeoplePage view={view} />,
    ...Object.fromEntries(
      view.people.map((person) => [
        personPage(person.id, view.me.id),
        () => <ProfilePage view={view} person={person} />,
      ]),
    ),
    me: () => <ProfilePage view={view} person={view.me} />,
  }
}

// A page that is not built yet: a tab's own, or one below it.
function bare(view: View, tab: Tab, title: string = TABS[tab]) {
  return function Bare() {
    return <BarePage view={view} tab={tab} title={title} />
  }
}

/**
 * Where the bar's switch leads from `page`: to the same page in the other state where that
 * state has it, else to the nearest page above it that the state has (from a project that
 * exists only later to Projects), at last to the state's own address.
 */
export function switchTo(state: StateId, page: string): string {
  const pages = pagesOf(state)
  let path = page
  while (!Object.hasOwn(pages, path)) path = path.slice(0, Math.max(path.lastIndexOf('/'), 0))
  return at(state, path)
}

/** Every address of the prototype, the site's root first. */
export function allAddresses(): string[] {
  return [
    '/',
    ...STATE_IDS.flatMap((state) => Object.keys(pagesOf(state)).map((page) => at(state, page))),
  ]
}
