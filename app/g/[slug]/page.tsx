import { notFound } from 'next/navigation'
import { GroupView } from '@/components/group-view'
import { getGroup } from '@/data/groups'
import { requireOnboarded } from '@/lib/session'

// A local group's page (Spec 12).
export default async function LocalGroupPage({ params, searchParams }: PageProps<'/g/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getGroup(person, (await params).slug)
  if (!group || group.kind !== 'local_group') notFound()
  return <GroupView person={person} group={group} discord={(await searchParams).discord} />
}
