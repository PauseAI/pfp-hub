import Link from 'next/link'
import { markTaskDone, takeTask, undoTaskDone } from '@/app/projects/actions'
import type { Person } from '@/data/people'
import type { ProjectPage, ProjectTask } from '@/data/projects'
import { groupPath, profilePath, stepPath, taskFormPath } from '@/lib/links'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { Markdown } from './markdown'
import { button, Crumb, DoneLine, MetaItem, MetaList, PageHead, quietAction, textLink } from './ui'

// A collab's task's page (the project ",create hub v2", Spec 14.1; P 15.2), as a quest's step
// has one, for whoever may open its project: its title, whose it is, its how-to. A member of the
// project takes it while it is open; whoever has it marks it done, which then says so on that
// line, with Undo, and offers below it the next task: their own next one, else the first that
// is open. Nothing changes once the project has ended, and whoever left the project changes
// nothing of the tasks they had done there (rule 36). Whoever manages it gets Edit,
// the task's form in Manage, while it runs. The address is the task's number among its
// project's tasks, from 1 (app/projects/[slug]/[step]).

export function TaskView({
  person,
  project,
  task,
}: {
  person: Person
  project: ProjectPage
  task: ProjectTask
}) {
  const runs = !project.ended
  const isMember = project.membership === 'member'
  const acts = runs && isMember && task.mine
  const others = project.tasks.filter((other) => other.id !== task.id && !other.done)
  const next =
    others.find((other) => other.mine) ??
    (isMember ? others.find((other) => !other.assignee) : undefined)
  const pathOf = (one: ProjectTask) => stepPath(project, project.tasks.indexOf(one) + 1)
  const taskId = <input type="hidden" name="task" value={task.id} />

  let actions = null
  if (acts && task.done) {
    actions = (
      <DoneLine
        undo={
          <form action={undoTaskDone}>
            {taskId}
            <button className={`${quietAction} min-h-11 px-1.5`} data-testid="undo">
              Undo
            </button>
          </form>
        }
        next={
          next && (
            <Link href={pathOf(next)} className={button.primary} data-testid="next-task">
              Next: {next.title} <Icon name="right" />
            </Link>
          )
        }
      />
    )
  } else if (acts) {
    actions = (
      <form action={markTaskDone}>
        {taskId}
        <button className={button.primary} data-testid="mark-done">
          <Icon name="check" /> Mark done
        </button>
      </form>
    )
  } else if (runs && isMember && !task.assignee && !task.done) {
    actions = (
      <form action={takeTask}>
        {taskId}
        <button className={button.primary} data-testid="take-task">
          Take this task
        </button>
      </form>
    )
  }

  return (
    <HubFrame person={person} tab="projects">
      <Crumb
        href={groupPath(project)}
        aside={
          project.canManage &&
          runs && (
            <Link href={taskFormPath(project, task.id)} className={button.tool} data-testid="edit">
              Edit
            </Link>
          )
        }
      >
        {project.name}
      </Crumb>
      <PageHead
        eyebrow={`Task ${project.tasks.indexOf(task) + 1} of ${project.tasks.length}`}
        title={task.title}
      >
        <MetaList>
          <MetaItem icon="user">
            {task.assignee ? (
              <Link
                href={profilePath(task.assignee.id)}
                className={textLink}
                data-testid="assignee"
              >
                {task.mine ? 'You' : task.assignee.name}
              </Link>
            ) : (
              <span data-testid="assignee">Open</span>
            )}
          </MetaItem>
          {task.done && !acts && <MetaItem icon="check">Done</MetaItem>}
        </MetaList>
      </PageHead>
      {task.body && (
        <div data-testid="how-to">
          <Markdown>{task.body}</Markdown>
        </div>
      )}
      {actions && (
        <div className="mt-8 border-t-2 border-ink pt-6" data-testid="task-actions">
          {actions}
        </div>
      )}
    </HubFrame>
  )
}
