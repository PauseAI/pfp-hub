import { notFound } from 'next/navigation'
import { GroupView } from '@/components/group-view'
import { getGroup } from '@/data/groups'
import { requireOnboarded } from '@/lib/session'

// A stream's page, and that of Quick actions, which is stream-shaped (Spec 11, 13).
export default async function StreamPage({ params, searchParams }: PageProps<'/s/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getGroup(person, (await params).slug)
  if (!group || (group.kind !== 'stream' && group.kind !== 'quick_actions')) notFound()
  return <GroupView person={person} group={group} discord={(await searchParams).discord} />
}
