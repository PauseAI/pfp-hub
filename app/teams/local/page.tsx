import { HubFrame } from '@/components/hub-frame'
import { TeamCard } from '@/components/team-card'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listTeams } from '@/data/teams'
import { requireInHub } from '@/lib/session'

// "All local teams" (P 18): every community and group, nearest first, each with its miles and
// what you are there.
export default async function LocalTeamsPage() {
  const person = await requireInHub()
  const { local } = await listTeams(person)

  return (
    <HubFrame person={person} tab="teams" wide>
      <Crumb href="/teams">Teams</Crumb>
      <PageHead eyebrow="Join a local team" title="All local teams" />
      {local.length > 0 ? (
        <Grid>
          {local.map((team) => (
            <TeamCard key={team.id} team={team} standing />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-teams">No local teams yet.</Empty>
      )}
    </HubFrame>
  )
}
