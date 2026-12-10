import { TaskPage } from '@/components/task-page'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A template's task's page, as a project's (components/task-page.tsx), below /templates/
// (lib/project-page.ts).
export default async function TemplateTaskPage({
  params,
}: PageProps<'/templates/[slug]/[number]'>) {
  const person = await requireInHub()
  const { slug, number } = await params
  const project = await projectAt(person, slug, 'templates', `/${encodeURIComponent(number)}`)
  return <TaskPage person={person} project={project} number={number} />
}
