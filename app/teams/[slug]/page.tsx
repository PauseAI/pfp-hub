import { notFound } from 'next/navigation'
import { TeamView } from '@/components/team-view'
import { groupMessaging } from '@/data/messages'
import { listTeamProjects } from '@/data/projects'
import { getTeam, listNearby } from '@/data/teams'
import { readHello } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// A team's page (P 19): a local community's, a local group's, a national team's. With
// messaging, what it offers of its channel (the vault's project ",implement messaging in the
// hub", Spec 31.1; data/messages.ts), for whoever has it; of a local circle right after it was
// started or joined (`?hello=1`), the box that leads to it to introduce oneself there. Of a
// local circle or a local group, for its own people, who else in the hub lives near it (rule 69).
export default async function TeamPage({ params, searchParams }: PageProps<'/teams/[slug]'>) {
  const person = await requireInHub()
  const { slug } = await params
  const team = await getTeam(person, slug)
  if (!team) notFound()
  const [projects, messaging, nearby] = await Promise.all([
    listTeamProjects(person, slug),
    groupMessaging(person, team.id),
    listNearby(person, slug),
  ])
  const { discord, hello, told } = await searchParams
  return (
    <TeamView
      person={person}
      team={team}
      projects={projects}
      discord={discord}
      told={told}
      messaging={messaging}
      nearby={nearby}
      hello={readHello(hello)}
    />
  )
}
