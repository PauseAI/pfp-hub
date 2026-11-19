import { HubFrame } from '@/components/hub-frame'
import { ProjectCard } from '@/components/project-card'
import { Crumb, Empty, Grid, PageHead } from '@/components/ui'
import { listProjects } from '@/data/projects'
import { requireInHub } from '@/lib/session'

// "Past projects" (P 15.5): what was set to Done or Cancelled, of the projects listed for
// everyone and your own. Each still opens, with its steps or tasks and its members: nothing
// is deleted.
export default async function PastProjectsPage() {
  const person = await requireInHub()
  const { past } = await listProjects(person)

  return (
    <HubFrame person={person} tab="projects" wide>
      <Crumb href="/projects">Projects</Crumb>
      <PageHead eyebrow="Ended" title="Past projects" />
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
