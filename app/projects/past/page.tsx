import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { ProjectCard } from '@/components/project-card'
import { Crumb } from '@/components/crumb'
import { Empty, Grid, PageHead } from '@/components/ui'
import { listProjects } from '@/data/projects'
import { requireInHub } from '@/lib/session'

// "Past projects" (P 15.5; Spec 21.2), for admins: what was set to Done or Cancelled, of the
// projects listed for everyone and their own. Each still opens, with its steps or tasks and
// its members: nothing is deleted. Everyone else finds their own below their projects.
export default async function PastProjectsPage() {
  const person = await requireInHub()
  const { past } = await listProjects(person)
  if (past === null) notFound()

  return (
    <HubFrame person={person} tab="projects" wide>
      <Crumb href="/projects">Projects</Crumb>
      <PageHead title="Past projects" />
      {past.length > 0 ? (
        <Grid>
          {past.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-past">Nothing has ended yet.</Empty>
      )}
    </HubFrame>
  )
}
