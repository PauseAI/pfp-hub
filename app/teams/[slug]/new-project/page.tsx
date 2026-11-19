import { notFound, redirect } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { ProjectForm } from '@/components/project-form'
import { Crumb, PageHead } from '@/components/ui'
import { listTemplates } from '@/data/projects'
import { getTeam } from '@/data/teams'
import { groupPath, teamProjectPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// "Create team project" (P 19), from a team's page, for whoever is in the team: the form of
// "Create a project", empty or filled in from the template that `?template=` names. "Create
// project" makes it a project of this team and opens its page.
export default async function TeamProjectPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/new-project'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  if (!team) notFound()
  if (!team.leave) redirect(groupPath(team))
  const { template: slug } = await searchParams
  const templates = await listTemplates(person)

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href={groupPath(team)}>{team.name}</Crumb>
      <PageHead eyebrow={team.name} title="Create team project" />
      <ProjectForm
        templates={templates}
        template={templates.find((template) => template.slug === slug)}
        team={team.slug}
        page={teamProjectPath(team)}
        back={groupPath(team)}
      />
    </HubFrame>
  )
}
