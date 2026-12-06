import { notFound } from 'next/navigation'
import { TeamView } from '@/components/team-view'
import { groupMessaging } from '@/data/messages'
import { listTeamProjects } from '@/data/projects'
import { getTeam } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { readHello } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// A team's page (P 19): a local community's, a local group's, a national team's. With
// messaging, what it offers of its channel (the vault's project ",implement messaging in the
// hub", Spec 31.1; data/messages.ts), for whoever has it; of a local circle right after it was
// started or joined (`?hello=`), the box to say hello there, which comes back with what was
// typed where it was not sent (`?kept=`).
export default async function TeamPage({ params, searchParams }: PageProps<'/teams/[slug]'>) {
  const person = await requireInHub()
  const { slug } = await params
  const team = await getTeam(person, slug)
  if (!team) notFound()
  const [projects, messaging] = await Promise.all([
    listTeamProjects(person, slug),
    groupMessaging(person, team.id),
  ])
  const { discord, emailed, hello, kept } = await searchParams
  return (
    <TeamView
      person={person}
      team={team}
      projects={projects}
      discord={discord}
      emailed={emailed}
      messaging={messaging}
      hello={readHello(hello)}
      kept={keptFor(person, kept)}
    />
  )
}
