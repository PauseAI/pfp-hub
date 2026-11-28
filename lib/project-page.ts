import { notFound, permanentRedirect } from 'next/navigation'
import type { Person } from '@/data/people'
import { getProject, type ProjectPage } from '@/data/projects'
import { groupPath } from './links'

/**
 * The project a page of a project or of a template is of (`getProject`): a template's pages
 * are below /templates/, any other project's below /projects/ (`groupPath`; since 2026-11-28,
 * the vault's project ",get protest project template live on the hub"). Asked for below the
 * other one (`below`), the page leads to its own address for good, with what stands after the
 * project's there (`rest`), so that a link sent before a project became a template, or stopped
 * being one, still works. Not found for whoever may not open it.
 */
export async function projectAt(
  person: Person,
  slug: string,
  below: 'projects' | 'templates',
  rest = '',
): Promise<ProjectPage> {
  const project = await getProject(person, slug)
  if (!project) notFound()
  if (project.template !== (below === 'templates')) {
    permanentRedirect(`${groupPath(project)}${rest}`)
  }
  return project
}
