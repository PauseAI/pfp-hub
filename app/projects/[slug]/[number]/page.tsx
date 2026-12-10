import { TaskPage } from '@/components/task-page'
import { keptFor } from '@/lib/kept'
import { backTo } from '@/lib/links'
import { projectAt } from '@/lib/project-page'
import { requireInHub } from '@/lib/session'

// A project's task's page (components/task-page.tsx): its number among them, from 1, which a
// quest's step kept as a task (since 2026-12-10). A template's are below /templates/
// (lib/project-page.ts), where this leads. A report or a result that was not saved comes back
// to it (`?kept=`, lib/kept.ts). A task's discussion stands open at `?discussion`, where its
// forms lead back to without scripts, with its replies from the one `replies` names where "Show
// earlier replies" led, and with `edit` a message of it open to edit (the vault's project
// ",implement messaging in the hub", Spec 8, 13, 22 and 31); opened from a conversation, its way
// back leads there (`back`). A task just taken asks to book the time for it (`?taken=1`).
export default async function ProjectTaskPage({
  params,
  searchParams,
}: PageProps<'/projects/[slug]/[number]'>) {
  // Before anything is read: what is written from here on, the signal tells.
  const now = new Date()
  const person = await requireInHub()
  const { slug, number } = await params
  const project = await projectAt(person, slug, 'projects', `/${encodeURIComponent(number)}`)
  const { discord, kept, discussion, replies, edit, back, taken } = await searchParams
  return (
    <TaskPage
      person={person}
      project={project}
      number={number}
      discord={discord}
      kept={keptFor(person, kept)}
      now={now}
      discussion={discussion !== undefined}
      replies={typeof replies === 'string' ? replies : null}
      edit={typeof edit === 'string' ? edit : null}
      back={backTo(back)}
      taken={taken === '1'}
    />
  )
}
