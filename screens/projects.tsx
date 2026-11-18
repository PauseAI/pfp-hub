import Link from 'next/link'
import { CheckBox } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Act } from '@/components/mock'
import { ProjectCard } from '@/components/project-card'
import { NearbyTeam } from '@/components/team-card'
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
import { firstNameOf } from '@/lib/format'
import { at } from '@/lib/links'
import { inLocalTeam, nearbyTeams, RECOMMENDED, type View } from '@/world'

/**
 * Projects, the page the hub opens on (Spec 14), top to bottom: what the hub asks at this
 * moment, if anything (the local team nearby, for whoever is in none; whether to renew the
 * commitment and ask to become a permanent member, once the trial month is over); your projects, Get started among them from the first minute; the
 * recommended projects you are not in, with the way to all of them; "Create a project" and
 * "Past projects".
 */
export function ProjectsPage({ view }: { view: View }) {
  const current = view.projects.filter((project) => !project.ended)
  const yours = current.filter((project) => project.joined)
  const recommended = RECOMMENDED.flatMap((slug) =>
    current.filter((project) => project.slug === slug && !project.joined),
  )
  const nearby = inLocalTeam(view) ? undefined : nearbyTeams(view)[0]

  return (
    <HubFrame view={view} tab="projects" wide>
      <PageHead eyebrow={`Hi ${firstNameOf(view.me.name)}`} title="Projects">
        {view.monthEnd && view.me.standing === 'trial' && (
          <Callout
            title="Your first month is over. Do you want to become a permanent member?"
            action={
              <Act className={button.primary} testId="stay-on">
                Send request
              </Act>
            }
            testId="month-end"
          >
            <CheckBox
              name="commitment"
              label="Yes, I renew my commitment: at least 5 hours a month."
              testId="renew"
              className="mt-3 text-blue"
            />
          </Callout>
        )}
        {nearby && <NearbyTeam view={view} team={nearby} label="Near you" />}
      </PageHead>

      <Section title="Your projects" testId="yours">
        <Grid>
          {yours.map((project) => (
            <ProjectCard key={project.slug} view={view} project={project} />
          ))}
        </Grid>
      </Section>

      <Section title="Join national projects" testId="join">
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
            Browse more national projects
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

/**
 * "Browse more national projects": every project that is listed for everyone, the recommended
 * ones first. A team's own project is not among them: it stands on its team's page.
 */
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
      <PageHead eyebrow="Join national projects" title="All national projects" />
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
