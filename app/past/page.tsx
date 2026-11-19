import { StreamCard } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { isPastActivity, listGroups } from '@/data/groups'
import { requireInHub } from '@/lib/session'

// Your past activities, from the foot of "Your current activities" on the main page: the
// projects that have ended which you were in or led, by name; an admin's are all of them. A
// project's page stays as it was for its members, and its lead finds Manage there.
export default async function PastActivitiesPage() {
  const person = await requireInHub()
  const past = (await listGroups(person)).filter((group) => isPastActivity(person, group))

  return (
    <HubFrame person={person} tab="projects" wide>
      <Crumb href="/">Projects</Crumb>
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
