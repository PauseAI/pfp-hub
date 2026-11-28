import { ProjectView } from '@/components/project-view'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A template's page (the vault's project ",get protest project template live on the hub",
// Spec 14.3 to 14.5): a project's page, which nobody joins, with "Use this template". Below
// /templates/ since 2026-11-28 (lib/project-page.ts): its address below /projects/ leads here,
// and a project that is no template is not found here but at its own.
export default async function TemplatePage({ params }: PageProps<'/templates/[slug]'>) {
  const person = await requireInHub()
  const project = await projectAt(person, (await params).slug, 'templates')
  return <ProjectView person={person} project={project} />
}
