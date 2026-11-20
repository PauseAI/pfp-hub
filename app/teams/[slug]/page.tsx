import { notFound } from 'next/navigation'
import { TeamView } from '@/components/team-view'
import { listTeamProjects } from '@/data/projects'
import { getTeam } from '@/data/teams'
import { requireInHub } from '@/lib/session'

// A team's page (P 19): a local community's, a local group's, a national team's.
export default async function TeamPage({ params, searchParams }: PageProps<'/teams/[slug]'>) {
  const person = await requireInHub()
  const { slug } = await params
  const team = await getTeam(person, slug)
  if (!team) notFound()
  const projects = await listTeamProjects(person, slug)
  return (
    <TeamView
      person={person}
      team={team}
      projects={projects}
      discord={(await searchParams).discord}
    />
  )
}
