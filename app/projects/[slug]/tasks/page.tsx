import { AllTasksView } from '@/components/task-view'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A project's tasks all in full, one below the other, to read (components/task-view.tsx). A
// template's are below /templates/ (lib/project-page.ts), where this leads.
export default async function AllTasksPage({ params }: PageProps<'/projects/[slug]/tasks'>) {
  const person = await requireInHub()
  const project = await projectAt(person, (await params).slug, 'projects', '/tasks')
  return <AllTasksView person={person} project={project} />
}
