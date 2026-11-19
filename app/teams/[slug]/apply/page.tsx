import { notFound, redirect } from 'next/navigation'
import { ApplyView } from '@/components/apply-view'
import { getTeam } from '@/data/teams'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// The apply page of a team that is joined by application, a local group or a national team (P
// 17.4): its questions, or one text. Whoever cannot apply (they are in it, wait on it or lead
// it; a community, which anybody joins) is sent to its page.
export default async function TeamApplyPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/apply'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  if (!team) notFound()
  if (team.way !== 'apply') redirect(groupPath(team))
  return (
    <ApplyView
      person={person}
      group={{ ...team, commitment: '' }}
      error={Boolean((await searchParams).error)}
    />
  )
}
