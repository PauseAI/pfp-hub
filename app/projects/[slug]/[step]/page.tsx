import { StepView } from '@/components/step-view'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A quest's step's page, or a collab's task's (components/step-view.tsx): its number among
// them, from 1. A template's are below /templates/ (lib/project-page.ts), where this leads.
export default async function StepPage({
  params,
  searchParams,
}: PageProps<'/projects/[slug]/[step]'>) {
  const person = await requireInHub()
  const { slug, step } = await params
  const project = await projectAt(person, slug, 'projects', `/${encodeURIComponent(step)}`)
  return (
    <StepView
      person={person}
      project={project}
      number={step}
      discord={(await searchParams).discord}
    />
  )
}
