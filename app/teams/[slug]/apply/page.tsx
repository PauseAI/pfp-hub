import { notFound, redirect } from 'next/navigation'
import { applicationTexts, ApplyView } from '@/components/apply-view'
import { NotSaved } from '@/components/form'
import { getTeam } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// The apply page of a team that is joined by application, a national team (P 17.4): its
// questions, or one text. Whoever cannot apply (they are in it, wait on it or lead it; a local
// group, which anybody joins) is sent to its page, or, with an application that came back
// unsaved (lib/kept.ts), finds what they wrote to copy.
export default async function TeamApplyPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/apply'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  if (!team) notFound()
  const kept = keptFor(person, (await searchParams).kept)
  if (team.way !== 'apply') {
    if (kept) return <NotSaved person={person} kept={kept} fields={applicationTexts(team)} />
    redirect(groupPath(team))
  }
  return <ApplyView person={person} group={{ ...team, commitment: '' }} kept={kept} />
}
