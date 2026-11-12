import { StreamCard, streamOrder } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listGroups } from '@/data/groups'
import { hasRound } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'

// Every stream that has not ended, from "Browse all streams" on the main page (the revamp's
// Spec 4): the open ones first, the nearest day to apply by first, then the closed ones, which
// the main page leaves out; each with its days and your standing in it.
export default async function AllStreamsPage() {
  const person = await requireOnboarded()
  const streams = (await listGroups(person))
    .filter((group) => hasRound(group.kind) && group.phase !== 'past')
    .sort(streamOrder)

  return (
    <HubFrame person={person} wide>
      <Crumb href="/">Your hub</Crumb>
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
