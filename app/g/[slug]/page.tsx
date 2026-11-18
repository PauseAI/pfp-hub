import { notFound } from 'next/navigation'
import { GroupView } from '@/components/group-view'
import { getGroup } from '@/data/groups'
import { isTeam } from '@/lib/kinds'
import { requireOnboarded } from '@/lib/session'

// A team's page: a local community's, a local group's, a national team's.
export default async function TeamPage({ params, searchParams }: PageProps<'/g/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getGroup(person, (await params).slug)
  if (!group || !isTeam(group.kind)) notFound()
  return <GroupView person={person} group={group} discord={(await searchParams).discord} />
}
