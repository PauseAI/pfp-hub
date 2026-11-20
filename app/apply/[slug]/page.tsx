import { notFound, redirect } from 'next/navigation'
import { getGroup } from '@/data/groups'
import { applyPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// An apply page's address of before v2, /apply/<slug>, which leads shared: it leads to the
// apply page of the same project, team or vacancy at P's address (the project ",create hub
// v2", Spec 13.6), for whoever may see it. Whoever is not in the hub goes their way in first.
export default async function OldApplyPage({ params }: PageProps<'/apply/[slug]'>) {
  const person = await requireInHub()
  const group = await getGroup(person, (await params).slug)
  if (!group) notFound()
  redirect(applyPath(group))
}
