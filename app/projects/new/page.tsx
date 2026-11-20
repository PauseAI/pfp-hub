import { HubFrame } from '@/components/hub-frame'
import { ProjectForm } from '@/components/project-form'
import { Crumb, PageHead } from '@/components/ui'
import { listTemplates } from '@/data/projects'
import { requireInHub } from '@/lib/session'

// "Create a project" (P 15.4), from Projects: the form, which a template picked in it fills
// in. "Create project" makes it and opens its page.
export default async function NewProjectPage({ searchParams }: PageProps<'/projects/new'>) {
  const person = await requireInHub()
  const { error } = await searchParams
  const templates = await listTemplates(person)

  return (
    <HubFrame person={person} tab="projects">
      <Crumb href="/projects">Projects</Crumb>
      <PageHead eyebrow="New" title="Create a project" />
      <ProjectForm
        templates={templates}
        back="/projects"
        notice={error ? 'Give it a name, and say what it is.' : undefined}
      />
    </HubFrame>
  )
}
