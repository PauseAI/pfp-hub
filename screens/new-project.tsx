import { HubFrame } from '@/components/hub-frame'
import { ProjectForm } from '@/components/project-form'
import { Crumb, PageHead } from '@/components/ui'
import { at, projectPage } from '@/lib/links'
import { stateThatShows, viewOf, type View } from '@/world'

/**
 * "Create a project" (Spec 15.4). Create leads to the volunteer's own project that waits for
 * approval, in the state that has it.
 */
export function NewProjectPage({ view }: { view: View }) {
  const waits = (later: View) =>
    later.projects.find(
      (project) => project.listing === 'waiting' && project.creator?.id === later.me.id,
    )
  const created = stateThatShows(view, (later) => waits(later) !== undefined)
  const back = at(view.state, 'projects')
  return (
    <HubFrame view={view} tab="projects">
      <Crumb href={back}>Projects</Crumb>
      <PageHead eyebrow="New" title="Create a project" />
      <ProjectForm
        to={created ? at(created, projectPage(waits(viewOf(created))!.slug)) : undefined}
        back={back}
      />
    </HubFrame>
  )
}
