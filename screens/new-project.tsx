import { HubFrame } from '@/components/hub-frame'
import { ProjectForm } from '@/components/project-form'
import { Crumb, PageHead } from '@/components/ui'
import { at, newProjectPage, projectPage } from '@/lib/links'
import { stateThatShows, viewOf, type Template, type View } from '@/world'

/**
 * "Create a project" (Spec 15.4), empty or filled in from a template. Create on the empty form
 * leads to the volunteer's own project that waits for approval, in the state that has it.
 */
export function NewProjectPage({ view, template }: { view: View; template?: Template }) {
  const waits = (later: View) =>
    later.projects.find(
      (project) => project.listing === 'waiting' && project.creator?.id === later.me.id,
    )
  const created = template ? null : stateThatShows(view, (later) => waits(later) !== undefined)
  const back = at(view.state, 'projects')
  return (
    <HubFrame view={view} tab="projects">
      <Crumb href={back}>Projects</Crumb>
      <PageHead eyebrow="New" title="Create a project" />
      <ProjectForm
        to={created ? at(created, projectPage(waits(viewOf(created))!.slug)) : undefined}
        back={back}
        template={template}
        pageOf={(slug) => at(view.state, newProjectPage(slug))}
      />
    </HubFrame>
  )
}
