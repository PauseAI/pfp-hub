import { StreamCard } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listGroups } from '@/data/groups'
import { isProject } from '@/lib/kinds'
import { requireInHub } from '@/lib/session'

// Every listed project that has not ended, from "Browse all streams" on the main page, by
// name, each with your standing in it.
export default async function AllStreamsPage() {
  const person = await requireInHub()
  const streams = (await listGroups(person)).filter(
    (group) => isProject(group.kind) && group.listed && group.ended === null,
  )

  return (
    <HubFrame person={person} tab="projects" wide>
      <Crumb href="/">Projects</Crumb>
      <PageHead eyebrow="Join a stream" title="All streams" />
      {streams.length > 0 ? (
        <Grid>
          {streams.map((group) => (
            <StreamCard key={group.id} group={group} standing />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-streams">No streams yet.</Empty>
      )}
    </HubFrame>
  )
}
