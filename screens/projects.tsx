import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Act } from '@/components/mock'
import { ProjectCard } from '@/components/project-card'
import {
  button,
  Callout,
  Crumb,
  Grid,
  PageHead,
  Section,
  SmallLinks,
  textLink,
} from '@/components/ui'
import { firstNameOf, milesLabel } from '@/lib/format'
import { at, teamPage } from '@/lib/links'
import { NEARBY_MILES, RECOMMENDED, TEAM_KINDS, type TeamView, type View } from '@/world'

/**
 * Projects, the page the hub opens on (Spec 14), top to bottom: what the hub asks at this
 * moment, if anything (the local team nearby, for whoever is in none; whether to stay on, once
 * the trial month is over); your projects, Get started among them from the first minute; the
 * recommended projects you are not in, with the way to all of them; "Create a project" and
 * "Past projects".
 */
export function ProjectsPage({ view }: { view: View }) {
  const current = view.projects.filter((project) => !project.ended)
  const yours = current.filter((project) => project.joined)
  const recommended = RECOMMENDED.flatMap((slug) =>
    current.filter((project) => project.slug === slug && !project.joined),
  )
  const inLocalTeam = view.teams.some((team) => team.miles !== null && team.role)
  const nearby = view.teams
    .filter((team) => team.miles !== null && team.miles <= NEARBY_MILES)
    .sort((a, b) => a.miles! - b.miles!)[0]

  return (
    <HubFrame view={view} tab="projects" wide>
      <PageHead eyebrow={`Hi ${firstNameOf(view.me.name)}`} title="Projects">
        {view.monthEnd && view.me.standing === 'trial' && (
          <Callout
            title="Your first month is over."
            action={
              <Act className={button.primary} testId="stay-on">
                Stay on as a member
              </Act>
            }
            testId="month-end"
          >
            <p>Did you get to your 5 hours?</p>
          </Callout>
        )}
        {nearby && !inLocalTeam && <Nearby view={view} team={nearby} />}
      </PageHead>

      <Section title="Your projects" testId="yours">
        <Grid>
          {yours.map((project) => (
            <ProjectCard key={project.slug} view={view} project={project} />
          ))}
        </Grid>
      </Section>

      <Section title="Join a project" testId="join">
        <Grid>
          {recommended.map((project) => (
            <ProjectCard key={project.slug} view={view} project={project} />
          ))}
        </Grid>
        <SmallLinks>
          <Link
            href={at(view.state, 'projects/browse')}
            className="text-red underline hover:text-red-deep"
            data-testid="browse"
          >
            Browse more projects
          </Link>
        </SmallLinks>
      </Section>

      <div className="mt-11 flex flex-wrap items-center gap-x-6 gap-y-3 border-t-2 border-ink pt-6">
        <Link
          href={at(view.state, 'projects/new')}
          className={button.secondary}
          data-testid="create"
        >
          Create a project
        </Link>
        <Link href={at(view.state, 'projects/past')} className={textLink} data-testid="past">
          Past projects
        </Link>
      </div>
    </HubFrame>
  )
}

/** The nearest local team, for whoever is in none yet: a community is joined with one click. */
function Nearby({ view, team }: { view: View; team: TeamView }) {
  const page = at(view.state, teamPage(team.slug))
  return (
    <Callout
      label="Near you"
      title={
        <Link href={page} className="hover:underline" data-testid="nearby-team">
          {team.name}
        </Link>
      }
      action={
        team.kind === 'community' ? (
          <Act className={`${button.primary} min-w-[150px]`} testId="nearby-join">
            Join
          </Act>
        ) : (
          <Act to={page} className={`${button.primary} min-w-[150px]`} testId="nearby-join">
            Apply to join
          </Act>
        )
      }
      testId="nearby"
    >
      <p>
        {TEAM_KINDS[team.kind]} · {milesLabel(team.miles!)} · {team.people.length} members
      </p>
    </Callout>
  )
}

/** "Browse more projects": every listed project, the recommended ones first. */
export function BrowseProjectsPage({ view }: { view: View }) {
  const listed = view.projects.filter((project) => project.listing === 'listed' && !project.ended)
  const rank = (slug: string) => (RECOMMENDED as readonly string[]).indexOf(slug)
  const projects = [
    ...listed.filter(({ slug }) => rank(slug) >= 0).sort((a, b) => rank(a.slug) - rank(b.slug)),
    ...listed.filter(({ slug }) => rank(slug) < 0),
  ]
  return (
    <HubFrame view={view} tab="projects" wide>
      <Crumb href={at(view.state, 'projects')}>Projects</Crumb>
      <PageHead eyebrow="Join a project" title="All projects" />
      <Grid>
        {projects.map((project) => (
          <ProjectCard key={project.slug} view={view} project={project} standing />
        ))}
      </Grid>
    </HubFrame>
  )
}

/** "Past projects" (Spec 15.5): what its creator set Done or Cancelled. Nothing is deleted. */
export function PastProjectsPage({ view }: { view: View }) {
  const past = view.projects.filter((project) => project.ended)
  return (
    <HubFrame view={view} tab="projects" wide>
      <Crumb href={at(view.state, 'projects')}>Projects</Crumb>
      <PageHead eyebrow="Ended" title="Past projects" />
      <Grid>
        {past.map((project) => (
          <ProjectCard key={project.slug} view={view} project={project} standing />
        ))}
      </Grid>
    </HubFrame>
  )
}
