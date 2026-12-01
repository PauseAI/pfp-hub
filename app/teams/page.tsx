import Link from 'next/link'
import { KIND } from '@/components/group-cards'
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
import { KINDS } from '@/lib/manage'
import { requireInHub } from '@/lib/session'

// Teams (P 18; Spec 21.7): your teams, each with what you are there; the local groups and
// informal communities within 50 miles that you have no part in, nearest first, each with its
// kind and its way in, the nearest's in red, and where there is none, "Create an informal
// community" as the main button (also for whoever has no ZIP code, of whom none is within 50
// miles); the national teams you have no part in; at the foot, applying to lead a local group.
// No team stands twice. For whoever is in no local team they are "Get started with local
// organizing", first on the page (P 18): joining or creating one is the first step, and the
// quest that comes with an informal community goes on from there. Whoever is in one creates no
// second. Beside the title, for admins, "New national team" and "New local group", the forms
// that add one anywhere, a local group with its lead or an informal community without one
// (since 2026-11-30; before, "Add to the hub" on Projects had them). The words are those of
// 2026-12-01 (Simon, the vault's item `local group naming, and forming vs established groups`):
// before, both local kinds were a local group, "Forming" or "Established".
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
      <PageHead
        title="Teams"
        action={
          person.isAdmin && (
            <div className="flex flex-wrap gap-2">
              {KINDS.map((kind) => (
                <Link
                  key={kind}
                  href={`/manage?kind=${kind}`}
                  className={button.tool}
                  data-testid={`add-${kind}`}
                >
                  New {KIND[kind].toLowerCase()}
                </Link>
              ))}
            </div>
          )
        }
      />
      {inLocal && own}

      <Section
        title={
          inLocal ? 'Join a local group or informal community' : 'Get started with local organizing'
        }
        testId="local"
      >
        {nearby.length > 0 ? (
          nearby.map((team, index) => <NearbyTeam key={team.id} team={team} main={index === 0} />)
        ) : inLocal ? (
          <Empty testId="none-nearby">
            No other local group or informal community within {NEARBY_MILES} miles of you.
          </Empty>
        ) : (
          <Callout
            title={`No local group or informal community within ${NEARBY_MILES} miles of you.`}
            action={
              <Link href="/teams/new" className={button.primary} data-testid="create-community">
                Create an informal community
              </Link>
            }
            testId="none-nearby"
          />
        )}
        <SmallLinks>
          <Link
            href="/teams/local"
            className="text-blue underline hover:decoration-2"
            data-testid="all-local"
          >
            All local groups and informal communities
          </Link>
          {nearby.length > 0 && !inLocal && (
            <Link href="/teams/new" className="underline" data-testid="create-community">
              Create an informal community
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
