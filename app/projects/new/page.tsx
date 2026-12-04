import { HubFrame } from '@/components/hub-frame'
import { ProjectForm } from '@/components/project-form'
import { Crumb } from '@/components/crumb'
import { PageHead } from '@/components/ui'
import { listOwnTeams, listTemplates } from '@/data/projects'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'

// "Create a project" (P 15.4), from Projects: the form, which a template picked in it fills
// in, and from a template's "Use this template" with that template picked (`template`). Who it
// is shared with offers the person's teams. "Create project" makes it and opens its page; a
// form that was not saved comes back as it was sent (`?kept=`, lib/kept.ts).
export default async function NewProjectPage({ searchParams }: PageProps<'/projects/new'>) {
  const person = await requireInHub()
  const { kept, template } = await searchParams
  const [templates, teams] = await Promise.all([listTemplates(person), listOwnTeams(person)])

  return (
    <HubFrame person={person} tab="projects">
      <Crumb href="/projects">Projects</Crumb>
      <PageHead title="Create a project" />
      <ProjectForm
        templates={templates}
        picked={typeof template === 'string' ? template : undefined}
        teams={teams}
        back="/projects"
        kept={keptFor(person, kept)}
      />
    </HubFrame>
  )
}
