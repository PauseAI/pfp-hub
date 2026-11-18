import Link from 'next/link'
import { CommunityFields } from '@/components/community-fields'
import { FormActions, FormCard, TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Act } from '@/components/mock'
import { NearbyTeam, TeamCard } from '@/components/team-card'
import {
  button,
  Callout,
  Crumb,
  Empty,
  FootLink,
  Grid,
  PageHead,
  quietAction,
  Section,
  SmallLinks,
} from '@/components/ui'
import { at, teamPage } from '@/lib/links'
import {
  inLocalTeam,
  LOCAL_START,
  localTeams,
  NEARBY_MILES,
  nearbyTeams,
  stateThatShows,
  viewOf,
  type View,
} from '@/world'

/**
 * Teams (Spec 18), top to bottom: your teams, each with what you are there; the local teams
 * within 50 miles that you are not in, nearest first, each with its way in, the nearest's in
 * red, and where there is none, "Create your local community" as the main button; the national
 * teams you are not in and have not applied to; at the foot, applying to lead a local group.
 * No team stands twice. For whoever is in no local team the local teams are "Get started with
 * local organizing": joining or creating one is the first step, and the quest that comes with
 * a community goes on from there.
 */
export function TeamsPage({ view }: { view: View }) {
  const yours = view.teams.filter((team) => team.role !== null)
  const nearby = nearbyTeams(view)
  const settled = inLocalTeam(view)
  const national = view.teams.filter((team) => team.kind === 'national' && team.role === null)
  const create = at(view.state, 'teams/new')
  return (
    <HubFrame view={view} tab="teams" wide>
      <PageHead title="Teams" />

      {yours.length > 0 && (
        <Section title="Your teams" testId="yours">
          <Grid>
            {yours.map((team) => (
              <TeamCard key={team.slug} view={view} team={team} standing />
            ))}
          </Grid>
        </Section>
      )}

      <Section title={settled ? 'Join a local team' : LOCAL_START} testId="local">
        {nearby.length > 0 ? (
          nearby.map((team, index) => (
            <NearbyTeam key={team.slug} view={view} team={team} main={index === 0} />
          ))
        ) : settled ? (
          <Empty testId="none-nearby">
            No other local team within {NEARBY_MILES} miles of you.
          </Empty>
        ) : (
          <Callout
            title={`No local team within ${NEARBY_MILES} miles of you.`}
            action={
              <Link href={create} className={button.primary} data-testid="create-community">
                Create your local community
              </Link>
            }
            testId="none-nearby"
          />
        )}
        <SmallLinks>
          <Link
            href={at(view.state, 'teams/local')}
            className="text-blue underline hover:text-blue-deep"
            data-testid="all-local"
          >
            All local teams
          </Link>
          {nearby.length > 0 && !settled && (
            <Link href={create} className="underline" data-testid="create-community">
              Create a local community
            </Link>
          )}
        </SmallLinks>
      </Section>

      {national.length > 0 && (
        <Section title="Join national teams" testId="national">
          <Grid>
            {national.map((team) => (
              <TeamCard key={team.slug} view={view} team={team} />
            ))}
          </Grid>
        </Section>
      )}

      <FootLink
        href={at(view.state, 'teams/lead')}
        testId="lead"
        label="Apply to lead a local group"
      />
    </HubFrame>
  )
}

/** "All local teams": every community and group, nearest first, with what you are there. */
export function LocalTeamsPage({ view }: { view: View }) {
  return (
    <HubFrame view={view} tab="teams" wide>
      <Crumb href={at(view.state, 'teams')}>Teams</Crumb>
      <PageHead eyebrow="Join a local team" title="All local teams" />
      <Grid>
        {localTeams(view).map((team) => (
          <TeamCard key={team.slug} view={view} team={team} standing />
        ))}
      </Grid>
    </HubFrame>
  )
}

/**
 * "Create your local community" (Spec 18): the town, the name that follows from it, and a
 * description if they like. The town is filled in with the volunteer's own unless a local team
 * of that town exists already.
 * Create leads to the community the volunteer has started, in the state that has it. Whoever
 * is in a local team has no way here (app/pages.tsx).
 */
export function NewCommunityPage({ view }: { view: View }) {
  const taken = view.teams.some((team) => team.town === view.me.town)
  const started = (later: View) =>
    later.teams.find((team) => team.kind === 'community' && team.joined)
  const created = stateThatShows(view, (later) => started(later) !== undefined)
  const back = at(view.state, 'teams')
  return (
    <HubFrame view={view} tab="teams">
      <Crumb href={back}>Teams</Crumb>
      <PageHead eyebrow={LOCAL_START} title="Create your local community" />
      <FormCard testId="community-form">
        <CommunityFields town={taken ? '' : view.me.town.split(',')[0]} />
        <TextArea name="about" label="Description" optional rows={3} testId="description" />
        <FormActions>
          <Act
            to={created ? at(created, teamPage(started(viewOf(created))!.slug)) : undefined}
            className={button.primary}
            testId="create"
          >
            Create community
          </Act>
          <Link href={back} className={`${quietAction} px-1.5`} data-testid="cancel">
            Cancel
          </Link>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
