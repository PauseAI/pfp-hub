import { StepView } from '@/components/step-view'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A template's task's page, or a quest's step's, as a project's (components/step-view.tsx),
// below /templates/ (lib/project-page.ts).
export default async function TemplateStepPage({ params }: PageProps<'/templates/[slug]/[step]'>) {
  const person = await requireInHub()
  const { slug, step } = await params
  const project = await projectAt(person, slug, 'templates', `/${encodeURIComponent(step)}`)
  return <StepView person={person} project={project} number={step} />
}
