import { notFound } from 'next/navigation'
import { GroupView } from '@/components/group-view'
import { getGroup } from '@/data/groups'
import { isProject } from '@/lib/kinds'
import { requireOnboarded } from '@/lib/session'

// A project's page: a quest's, Get started among them, and a collab's (its tasks come with
// the pages of v2).
export default async function ProjectPage({ params, searchParams }: PageProps<'/s/[slug]'>) {
  const person = await requireOnboarded()
  const group = await getGroup(person, (await params).slug)
  if (!group || !isProject(group.kind)) notFound()
  return <GroupView person={person} group={group} discord={(await searchParams).discord} />
}
