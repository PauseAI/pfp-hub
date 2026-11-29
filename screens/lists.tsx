import Link from 'next/link'
import { GroupCard } from '@/components/group-card'
import { HubFrame } from '@/components/hub-frame'
import { Badge, button, Callout, Grid, PageHead, Section, WaitingCount } from '@/components/ui'
import { membersLabel, milesLabel } from '@/lib/format'
import { at, FEEDBACK as FEEDBACK_PAGE, groupPage } from '@/lib/links'
import { FEEDBACK, GROUPS, milesBetween, PROFILES, type View } from '@/world'

// Projects and Teams, as on `main` (its app/projects/page.tsx, app/teams/page.tsx), with no
// more than the way to the pages that messaging touches: a person's projects and teams, and
// those they could join; for an admin, beside the title, Feedback with the number of what is
// open (Spec 18). Get started is left out: it has no step about messaging (Spec 19).

export function ProjectsPage({ view }: { view: View }) {
  const projects = GROUPS.filter((group) => group.kind === 'project')
  const yours = projects.filter((group) => group.members.includes(view.me.id))
  // The projects that are listed for everyone: a team's own is on its team's page.
  const national = projects.filter((group) => !yours.includes(group) && !group.team)
  return (
    <HubFrame view={view} tab="projects" wide>
      <PageHead
        title="Projects"
        action={
          PROFILES[view.me.id].standing === 'admin' && (
            <Link
              href={at(view.state, FEEDBACK_PAGE)}
              className={`${button.tool} gap-2`}
              data-testid="feedback-link"
            >
              Feedback <WaitingCount count={FEEDBACK.filter((each) => !each.resolved).length} />
            </Link>
          )
        }
      />
      {yours.length > 0 && (
        <Section title="Your projects" testId="yours">
          <Grid>
            {yours.map((group) => (
              <GroupCard key={group.slug} view={view} group={group} />
            ))}
          </Grid>
        </Section>
      )}
      {national.length > 0 && (
        <Section title="Join national projects" testId="join">
          <Grid>
            {national.map((group) => (
              <GroupCard key={group.slug} view={view} group={group} />
            ))}
          </Grid>
        </Section>
      )}
    </HubFrame>
  )
}

export function TeamsPage({ view }: { view: View }) {
  const teams = GROUPS.filter((group) => group.kind === 'team')
  const yours = teams.filter((group) => group.members.includes(view.me.id))
  const nearby = teams.filter((group) => !yours.includes(group))
  return (
    <HubFrame view={view} tab="teams" wide>
      <PageHead title="Teams" />
      {yours.length > 0 && (
        <Section title="Your teams" testId="yours">
          <Grid>
            {yours.map((group) => (
              <GroupCard key={group.slug} view={view} group={group} />
            ))}
          </Grid>
        </Section>
      )}
      {nearby.length > 0 && (
        <Section title="Get started with local organizing" testId="local">
          {nearby.map((group) => (
            <Callout
              key={group.slug}
              kind={group.what}
              status={
                <Badge tone="ink" testId="status">
                  Established
                </Badge>
              }
              title={
                <Link
                  href={at(view.state, groupPage(group))}
                  className="hover:underline"
                  data-testid="nearby-team"
                >
                  {group.name}
                </Link>
              }
              action={
                <button type="button" className={`${button.primary} min-w-[150px]`}>
                  Join
                </button>
              }
              testId="nearby"
            >
              <p>
                {milesLabel(milesBetween(view.me.town, group.town!))} ·{' '}
                {membersLabel(group.members.length)}
              </p>
            </Callout>
          ))}
        </Section>
      )}
    </HubFrame>
  )
}
