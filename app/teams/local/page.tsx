import { HubFrame } from '@/components/hub-frame'
import { TeamCard } from '@/components/team-card'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listTeams } from '@/data/teams'
import { requireInHub } from '@/lib/session'

// "All local groups" (P 18; Spec 21.7): every one, forming or established, nearest first, each
// with its status, its miles and what you are there.
export default async function LocalTeamsPage() {
  const person = await requireInHub()
  const { local } = await listTeams(person)

  return (
    <HubFrame person={person} tab="teams" wide>
      <Crumb href="/teams">Teams</Crumb>
      <PageHead eyebrow="Join a local group" title="All local groups" />
      {local.length > 0 ? (
        <Grid>
          {local.map((team) => (
            <TeamCard key={team.id} team={team} standing />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-teams">No local groups yet.</Empty>
      )}
    </HubFrame>
  )
}
