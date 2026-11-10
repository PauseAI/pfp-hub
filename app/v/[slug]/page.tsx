import { notFound } from 'next/navigation'
import { GroupView } from '@/components/group-view'
import { getGroup } from '@/data/groups'
import { requireOnboarded } from '@/lib/session'

// A vacancy's page (Spec 16).
export default async function VacancyPage({ params }: PageProps<'/v/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getGroup(person, (await params).slug)
  if (!group || group.kind !== 'vacancy') notFound()
  return <GroupView person={person} group={group} />
}
