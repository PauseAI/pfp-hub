import { HubFrame } from '@/components/hub-frame'
import { ProjectCard } from '@/components/project-card'
import { Crumb } from '@/components/crumb'
import { Empty, Grid, PageHead } from '@/components/ui'
import { listProjects } from '@/data/projects'
import { requireInHub } from '@/lib/session'

// "Browse more national projects" (P 14.2): every project that is listed for everyone and has
// not ended, the recommended ones first, each with where you stand in it. A team's own project
// is not among them: it stands on its team's page.
export default async function BrowseProjectsPage() {
  const person = await requireInHub()
  const { national } = await listProjects(person)

  return (
    <HubFrame person={person} tab="projects" wide>
      <Crumb href="/projects">Projects</Crumb>
      <PageHead title="All national projects" />
      {national.length > 0 ? (
        <Grid>
          {national.map((project) => (
            <ProjectCard key={project.id} project={project} standing />
          ))}
        </Grid>
      ) : (
        <Empty testId="no-projects">No national projects yet.</Empty>
      )}
    </HubFrame>
  )
}
