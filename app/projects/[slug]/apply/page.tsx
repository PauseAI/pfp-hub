import { notFound, redirect } from 'next/navigation'
import { ApplyView } from '@/components/apply-view'
import { getProject } from '@/data/projects'
import { groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// The apply page of a project that is joined by application (P 15.3): its creator's questions,
// or one text. Whoever cannot apply (they are in it or wait on it, it has ended, it is a
// team's and they are not in the team) is sent to its page.
export default async function ProjectApplyPage({
  params,
  searchParams,
}: PageProps<'/projects/[slug]/apply'>) {
  const person = await requireInHub()
  const project = await getProject(person, (await params).slug)
  if (!project) notFound()
  if (project.way !== 'apply') redirect(groupPath(project))
  return (
    <ApplyView
      person={person}
      group={{ ...project, lead: project.lead ?? project.creator }}
      error={Boolean((await searchParams).error)}
    />
  )
}
