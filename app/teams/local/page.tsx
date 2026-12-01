import { HubFrame } from '@/components/hub-frame'
import { TeamCard } from '@/components/team-card'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listTeams } from '@/data/teams'
import { requireInHub } from '@/lib/session'

// "All local groups and informal communities" (P 18; Spec 21.7; since 2026-12-01, before "All
// local groups"): every one of both kinds, nearest first, each with its kind, its miles and what
// you are there.
export default async function LocalTeamsPage() {
  const person = await requireInHub()
  const { local } = await listTeams(person)

  return (
    <HubFrame person={person} tab="teams" wide>
      <Crumb href="/teams">Teams</Crumb>
      <PageHead title="All local groups and informal communities" />
      {local.length > 0 ? (
        <Grid>
          {local.map((team) => (
            <TeamCard key={team.id} team={team} standing />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-teams">No local groups or informal communities yet.</Empty>
      )}
    </HubFrame>
  )
}
