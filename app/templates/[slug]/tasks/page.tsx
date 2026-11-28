import { AllTasksView } from '@/components/task-view'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A template's tasks all in full, to read, as a project's (components/task-view.tsx), below
// /templates/ (lib/project-page.ts).
export default async function TemplateTasksPage({ params }: PageProps<'/templates/[slug]/tasks'>) {
  const person = await requireInHub()
  const project = await projectAt(person, (await params).slug, 'templates', '/tasks')
  return <AllTasksView person={person} project={project} />
}
