import { redirect } from 'next/navigation'
import { applicationTexts, ApplyView } from '@/components/apply-view'
import { NotSaved } from '@/components/form'
import { keptFor } from '@/lib/kept'
import { groupPath } from '@/lib/links'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// The apply page of a project that is joined by application (P 15.3): its creator's questions,
// or one text. Whoever cannot apply (they are in it or wait on it, it has ended, it is a
// team's and they are not in the team) is sent to its page, or, with an application that came
// back unsaved (lib/kept.ts), finds what they wrote to copy; a template's, which nobody joins,
// is below /templates/ (lib/project-page.ts).
export default async function ProjectApplyPage({
  params,
  searchParams,
}: PageProps<'/projects/[slug]/apply'>) {
  const person = await requireInHub()
  const project = await projectAt(person, (await params).slug, 'projects')
  const kept = keptFor(person, (await searchParams).kept)
  if (project.way !== 'apply') {
    if (kept) return <NotSaved person={person} kept={kept} fields={applicationTexts(project)} />
    redirect(groupPath(project))
  }
  return (
    <ApplyView
      person={person}
      group={{ ...project, lead: project.lead ?? project.creator }}
      kept={kept}
    />
  )
}
