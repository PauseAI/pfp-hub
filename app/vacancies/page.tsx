import { VacancyCard } from '@/components/group-cards'
import { HubFrame } from '@/components/hub-frame'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listGroups } from '@/data/groups'
import { requireOnboarded } from '@/lib/session'

// The open vacancies (Spec 16), each opening its page.
export default async function VacanciesPage() {
  const person = await requireOnboarded()
  const vacancies = await listGroups(person, 'vacancy')

  return (
    <HubFrame person={person}>
      <Crumb href="/">Your hub</Crumb>
      <PageHead eyebrow="Want to do more?" title="Volunteer vacancies" />
      {vacancies.length > 0 ? (
        <Grid>
          {vacancies.map((group) => (
            <VacancyCard key={group.id} group={group} />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-vacancies">No vacancies open at the moment</Empty>
      )}
    </HubFrame>
  )
}
