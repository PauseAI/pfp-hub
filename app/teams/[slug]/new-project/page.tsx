import { notFound, redirect } from 'next/navigation'
import { NotSaved } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { PROJECT_TEXTS, ProjectForm } from '@/components/project-form'
import { Crumb } from '@/components/crumb'
import { PageHead } from '@/components/ui'
import { listTemplates } from '@/data/projects'
import { getTeam } from '@/data/teams'
import { keptFor } from '@/lib/kept'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// "Create team project" (P 19), from a team's page, for whoever is in the team: the form of
// "Create a project", which a template picked in it fills in, with the team picked and fixed
// (the vault's project ",get protest project template live on the hub", Spec 14.7). "Create
// project" makes it a project of this team and opens its page; a form that was not saved
// comes back as it was sent (`?kept=`, lib/kept.ts), and where whoever sent it has left the
// team meanwhile, what they typed stands to copy.
export default async function TeamProjectPage({
  params,
  searchParams,
}: PageProps<'/teams/[slug]/new-project'>) {
  const person = await requireInHub()
  const team = await getTeam(person, (await params).slug)
  const kept = keptFor(person, (await searchParams).kept)
  if (!team || !team.leave) {
    if (kept) return <NotSaved person={person} kept={kept} fields={PROJECT_TEXTS} />
    if (!team) notFound()
    redirect(groupPath(team))
  }
  const templates = await listTemplates(person)

  return (
    <HubFrame person={person} tab="teams">
      <Crumb href={groupPath(team)}>{team.name}</Crumb>
      <PageHead title="Create team project" />
      <ProjectForm
        templates={templates}
        team={{ slug: team.slug, name: team.name }}
        back={groupPath(team)}
        kept={kept}
      />
    </HubFrame>
  )
}
