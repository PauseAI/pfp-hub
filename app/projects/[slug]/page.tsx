import { ProjectView } from '@/components/project-view'
import { groupMessaging, listTaskTalks } from '@/data/messages'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A project's page (P 15): a quest's, Get started among them, and a collab's. A template's is
// below /templates/ (lib/project-page.ts), where its address here leads. With messaging, what
// it offers of its channel and its tasks' discussions (the vault's project ",implement messaging
// in the hub", Spec 31.1; data/messages.ts), for whoever has it.
export default async function ProjectPage({ params, searchParams }: PageProps<'/projects/[slug]'>) {
  const person = await requireInHub()
  const project = await projectAt(person, (await params).slug, 'projects')
  const [messaging, talks] = await Promise.all([
    groupMessaging(person, project.id),
    project.kind === 'collab' ? listTaskTalks(person, project.id) : null,
  ])
  const { discord, emailed } = await searchParams
  return (
    <ProjectView
      person={person}
      project={project}
      discord={discord}
      emailed={emailed}
      messaging={messaging}
      talks={talks}
    />
  )
}
