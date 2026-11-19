import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { NearbyTeam, TeamCard } from '@/components/team-card'
import {
  button,
  Callout,
  Empty,
  FootLink,
  Grid,
  PageHead,
  Section,
  SmallLinks,
} from '@/components/ui'
import { getGroup } from '@/data/groups'
import { listTeams } from '@/data/teams'
import { LEAD_PATH, NEARBY_MILES, START_A_GROUP_SLUG } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// Teams (P 18; Spec 21): your teams, each with what you are there; the local teams within 50
// miles that you have no part in, nearest first, each with its way in, the nearest's in red,
// and where there is none, "Create your local community" as the main button; the national
// teams you have no part in; at the foot, applying to lead a local group. No team stands
// twice. For whoever is in no local team the local teams are "Get started with local
// organizing", first on the page: joining or creating one is the first step, and the quest
// that comes with a community goes on from there. Whoever is in one creates no second.
export default async function TeamsPage() {
  const person = await requireInHub()
  const [{ yours, nearby, national, inLocal }, leading] = await Promise.all([
    listTeams(person),
    getGroup(person, START_A_GROUP_SLUG),
  ])
  const own = yours.length > 0 && (
    <Section title="Your teams" testId="yours">
      <Grid>
        {yours.map((team) => (
          <TeamCard key={team.id} team={team} standing />
        ))}
      </Grid>
    </Section>
  )

  return (
    <HubFrame person={person} tab="teams" wide>
      <PageHead eyebrow="Local and national" title="Teams" />
      {inLocal && own}

      <Section
        title={inLocal ? 'Join a local team' : 'Get started with local organizing'}
        testId="local"
      >
        {nearby.length > 0 ? (
          nearby.map((team, index) => <NearbyTeam key={team.id} team={team} main={index === 0} />)
        ) : inLocal ? (
          <Empty testId="none-nearby">
            No other local team within {NEARBY_MILES} miles of you.
          </Empty>
        ) : (
          <Callout
            title={`No local team within ${NEARBY_MILES} miles of you.`}
            action={
              <Link href="/teams/new" className={button.primary} data-testid="create-community">
                Create your local community
              </Link>
            }
            testId="none-nearby"
          />
        )}
        <SmallLinks>
          <Link
            href="/teams/local"
            className="text-red underline hover:text-red-deep"
            data-testid="all-local"
          >
            All local teams
          </Link>
          {nearby.length > 0 && !inLocal && (
            <Link href="/teams/new" className="underline" data-testid="create-community">
              Create a local community
            </Link>
          )}
        </SmallLinks>
      </Section>
      {!inLocal && own}

      {national.length > 0 && (
        <Section title="Join national teams" testId="national">
          <Grid>
            {national.map((team) => (
              <TeamCard key={team.id} team={team} />
            ))}
          </Grid>
        </Section>
      )}

      {leading?.kind === 'vacancy' && (
        <FootLink href={LEAD_PATH} testId="lead" label="Apply to lead a local group" />
      )}
    </HubFrame>
  )
}
