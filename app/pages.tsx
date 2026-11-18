import type { ReactNode } from 'react'
import {
  at,
  becomeGroupPage,
  EDIT_PROFILE,
  newProjectPage,
  personPage,
  projectApplyPage,
  projectPage,
  stepPage,
  teamApplyPage,
  teamPage,
  teamProjectPage,
} from '@/lib/links'
import { AcceptanceEmailPage } from '@/screens/acceptance-email'
import { BecomeGroupPage, LeadPage, ProjectApplyPage, TeamApplyPage } from '@/screens/application'
import { ApplyPage } from '@/screens/apply'
import { NewProjectPage } from '@/screens/new-project'
import { PeoplePage } from '@/screens/people'
import { EditProfilePage, ProfilePage } from '@/screens/profile'
import { ProjectPage } from '@/screens/project'
import { BrowseProjectsPage, PastProjectsPage, ProjectsPage } from '@/screens/projects'
import { ResourcesPage } from '@/screens/resources'
import { StepPage } from '@/screens/step'
import { TeamPage, TeamProjectPage } from '@/screens/team'
import { LocalTeamsPage, NewCommunityPage, TeamsPage } from '@/screens/teams'
import { WaitingPage } from '@/screens/waiting'
import { WelcomeEmailPage } from '@/screens/welcome-email'
import {
  inLocalTeam,
  STATE_IDS,
  TEMPLATES,
  viewOf,
  type StateId,
  type TeamView,
  type View,
} from '@/world'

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
    // "Create a project": the form, empty and filled in from each template.
    ...Object.fromEntries(
      [undefined, ...TEMPLATES].map((template) => [
        newProjectPage(template?.slug),
        () => <NewProjectPage view={view} template={template} />,
      ]),
    ),
    'projects/past': () => <PastProjectsPage view={view} />,
    // Every project the volunteer may see; below a quest each of its steps, and below one that
    // asks its applicants questions the application, for whoever is not in it.
    ...Object.fromEntries(
      view.projects.flatMap((project) => [
        [projectPage(project.slug), () => <ProjectPage view={view} project={project} />],
        ...project.steps.map((_, index) => [
          stepPage(project.slug, index + 1),
          () => <StepPage view={view} project={project} index={index} />,
        ]),
        ...(project.questions && !project.joined && !project.ended
          ? [
              [
                projectApplyPage(project.slug),
                () => <ProjectApplyPage view={view} project={project} />,
              ],
            ]
          : []),
      ]),
    ),
    resources: () => <ResourcesPage view={view} />,
    teams: () => <TeamsPage view={view} />,
    'teams/local': () => <LocalTeamsPage view={view} />,
    'teams/lead': () => <LeadPage view={view} />,
    // Creating a community: for whoever is in no local team.
    ...(inLocalTeam(view) ? {} : { 'teams/new': () => <NewCommunityPage view={view} /> }),
    ...Object.assign({}, ...view.teams.map((team) => teamPages(view, team))),
    people: () => <PeoplePage view={view} />,
    ...Object.fromEntries(
      view.people.map((person) => [
        personPage(person.id, view.me.id),
        () => <ProfilePage view={view} person={person} />,
      ]),
    ),
    me: () => <ProfilePage view={view} person={view.me} />,
    [EDIT_PROFILE]: () => <EditProfilePage view={view} />,
  }
}

/**
 * A team's page, and below it what the volunteer can do there: apply, where one applies and
 * they have not; as a member start a team project, from nothing or from a template, and in a
 * community apply to become a local group.
 */
function teamPages(view: View, team: TeamView): Pages {
  const pages: Pages = { [teamPage(team.slug)]: () => <TeamPage view={view} team={team} /> }
  if (team.role === null && team.kind !== 'community') {
    pages[teamApplyPage(team.slug)] = () => <TeamApplyPage view={view} team={team} />
  }
  if (team.joined) {
    for (const template of [undefined, ...TEMPLATES]) {
      pages[teamProjectPage(team.slug, template?.slug)] = () => (
        <TeamProjectPage view={view} team={team} template={template} />
      )
    }
    if (team.kind === 'community') {
      pages[becomeGroupPage(team.slug)] = () => <BecomeGroupPage view={view} team={team} />
    }
  }
  return pages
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
