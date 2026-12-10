import { notFound } from 'next/navigation'
import { getDiscussion } from '@/data/messages'
import type { Person } from '@/data/people'
import type { ProjectPage } from '@/data/projects'
import type { Kept } from '@/lib/kept'
import { repliesPath, taskPath } from '@/lib/links'
import { zoneOf } from './messages/view'
import { TaskView } from './task-view'

// The page at a project's or a template's n-th place, its address's last part (`number`, from
// 1: app/projects/[slug]/[number], app/templates/[slug]/[number]): a task's page, `TaskView`
// (components/task-view.tsx), of a task for people and of a task for everyone alike (since
// 2026-12-10, round 2 of the vault's item "consider revamping projects so it's not project
// level quest vs collab but task level", Spec 7). Every task's page has its discussion for
// whoever opens its project's channel (data/messages.ts, `getDiscussion`), which `discussion`
// opens, `replies` shows from where "Show earlier replies" led, and `edit` has a message of
// open to edit; `now` is the moment the page was asked for, before anything was read, from
// which its signal asks what changed; `back`: the conversation a task's page was opened from,
// which its way back leads to.
export async function TaskPage({
  person,
  project,
  number,
  kept,
  now = new Date(),
  discussion = false,
  replies = null,
  edit = null,
  back = null,
  taken = false,
}: {
  person: Person
  project: ProjectPage
  number: string
  kept?: Kept | null
  now?: Date
  discussion?: boolean
  replies?: string | null
  edit?: string | null
  back?: string | null
  /** The person has just taken the task (`?taken=1`). */
  taken?: boolean
}) {
  const index = /^[1-9]\d{0,3}$/.test(number) ? Number(number) - 1 : -1
  const task = project.tasks.at(index)
  if (index < 0 || !task) notFound()
  const talk = project.template ? null : await getDiscussion(person, task.id, replies)
  const page = `${taskPath(project, index + 1)}?discussion`
  const onPage = talk && {
    talk,
    now,
    zone: await zoneOf(person),
    here: replies ? repliesPath(page, replies) : page,
    earlier: (id: string) => repliesPath(page, id),
    open: discussion,
    edit,
  }
  return (
    <TaskView
      person={person}
      project={project}
      task={task}
      kept={kept}
      back={back}
      taken={taken}
      discussion={onPage}
    />
  )
}
