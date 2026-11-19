import { notFound } from 'next/navigation'
import { ProjectView } from '@/components/project-view'
import { getProject } from '@/data/projects'
import { requireInHub } from '@/lib/session'

// A project's page (P 15): a quest's, Get started among them, and a collab's.
export default async function ProjectPage({ params, searchParams }: PageProps<'/projects/[slug]'>) {
  const person = await requireInHub()
  const project = await getProject(person, (await params).slug)
  if (!project) notFound()
  return <ProjectView person={person} project={project} discord={(await searchParams).discord} />
}
