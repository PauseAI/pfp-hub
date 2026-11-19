import { notFound, redirect } from 'next/navigation'
import { ApplyView } from '@/components/apply-view'
import { getGroup } from '@/data/groups'
import { isProject } from '@/lib/kinds'
import { applyPath, groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// The apply page of a team that is joined by application (a local group, a national team) and
// of the vacancy, at the address of before v2. A project's is below its own page
// (app/projects/[slug]/apply): its old address leads there (Spec 13.6). Whoever cannot apply
// here (one they are in, wait on or lead) is sent to its page; what anybody joins and a quest
// nobody joins have no apply page.
export default async function ApplyPage({ params, searchParams }: PageProps<'/apply/[slug]'>) {
  const person = await requireInHub()
  const group = await getGroup(person, (await params).slug)
  if (!group || !group.byApplication || group.enrolls !== null) notFound()
  if (isProject(group.kind)) redirect(applyPath(group))
  const closed =
    group.membership === 'member' ||
    group.membership === 'pending' ||
    group.lead?.id === person.id ||
    group.hidden
  if (closed) redirect(groupPath(group))
  return <ApplyView person={person} group={group} error={Boolean((await searchParams).error)} />
}
