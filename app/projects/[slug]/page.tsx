import { ProjectView } from '@/components/project-view'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A project's page (P 15): a quest's, Get started among them, and a collab's. A template's is
// below /templates/ (lib/project-page.ts), where its address here leads.
export default async function ProjectPage({ params, searchParams }: PageProps<'/projects/[slug]'>) {
  const person = await requireInHub()
  const project = await projectAt(person, (await params).slug, 'projects')
  return <ProjectView person={person} project={project} discord={(await searchParams).discord} />
}
