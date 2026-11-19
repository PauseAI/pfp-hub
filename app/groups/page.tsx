import { LocalGroupCard, milesTo } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listGroups } from '@/data/groups'
import { isLocal } from '@/lib/kinds'
import { requireInHub } from '@/lib/session'

// Every local team, community or group, nearest first, each with its distance and your
// standing in it.
export default async function AllLocalGroupsPage() {
  const person = await requireInHub()
  const groups = (await listGroups(person))
    .filter((group) => isLocal(group.kind))
    .map((group) => ({ group, miles: milesTo(person, group) }))
    .sort((a, b) => (a.miles ?? Infinity) - (b.miles ?? Infinity))

  return (
    <HubFrame person={person} tab="teams" wide>
      <Crumb href="/">Projects</Crumb>
      <PageHead eyebrow="Join a local group" title="All local groups" />
      {groups.length > 0 ? (
        <Grid>
          {groups.map(({ group, miles }) => (
            <LocalGroupCard key={group.id} group={group} miles={miles} standing />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-groups">No local groups yet.</Empty>
      )}
    </HubFrame>
  )
}
