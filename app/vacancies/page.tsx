import { VacancyCard } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listGroups } from '@/data/groups'
import { START_A_GROUP_SLUG } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// The open vacancies (Spec 16), each opening its page: national roles, so not Start a local group.
export default async function VacanciesPage() {
  const person = await requireInHub()
  const vacancies = (await listGroups(person, 'vacancy')).filter(
    (group) => group.slug !== START_A_GROUP_SLUG,
  )

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href="/">Projects</Crumb>
      <PageHead eyebrow="Want to do more?" title="Volunteer vacancies" />
      {vacancies.length > 0 ? (
        <Grid>
          {vacancies.map((group) => (
            <VacancyCard key={group.id} group={group} />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-vacancies">
          We’re currently planning which vacancies to open. Please check back in a week or so.
        </Empty>
      )}
    </HubFrame>
  )
}
