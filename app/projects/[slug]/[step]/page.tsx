import { StepView } from '@/components/step-view'
import { keptFor } from '@/lib/kept'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A quest's step's page, or a collab's task's (components/step-view.tsx): its number among
// them, from 1. A template's are below /templates/ (lib/project-page.ts), where this leads. A
// report or a result that was not saved comes back to it (`?kept=`, lib/kept.ts).
export default async function StepPage({
  params,
  searchParams,
}: PageProps<'/projects/[slug]/[step]'>) {
  const person = await requireInHub()
  const { slug, step } = await params
  const project = await projectAt(person, slug, 'projects', `/${encodeURIComponent(step)}`)
  const { discord, kept } = await searchParams
  return (
    <StepView
      person={person}
      project={project}
      number={step}
      discord={discord}
      kept={keptFor(person, kept)}
    />
  )
}
