import { StreamCard } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { isPastActivity, listGroups } from '@/data/groups'
import { requireOnboarded } from '@/lib/session'

// Your past activities, from the foot of "Your current activities" on the main page (the
// revamp's Spec 4): the streams that have ended which you were in or led, the latest first,
// each with its days; an admin's are all of them. A stream's page stays as it was for its members,
// and its lead finds Manage there, to copy its texts into the next round.
export default async function PastActivitiesPage() {
  const person = await requireOnboarded()
  const past = (await listGroups(person))
    .filter((group) => isPastActivity(person, group))
    .sort((a, b) => (b.lastDay ?? '').localeCompare(a.lastDay ?? ''))

  return (
    <HubFrame person={person} wide>
      <Crumb href="/">Your hub</Crumb>
      <PageHead eyebrow="Ended" title="Your past activities" />
      {past.length > 0 ? (
        <Grid>
          {past.map((group) => (
            <StreamCard key={group.id} group={group} standing />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-past">Nothing has ended yet.</Empty>
      )}
    </HubFrame>
  )
}
