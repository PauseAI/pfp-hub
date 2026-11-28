import Link from 'next/link'
import { askListing, endProject, join, joinAsAdmin, leaveGroup } from '@/app/projects/actions'
import { progressOf } from '@/data/groups'
import type { Person } from '@/data/people'
import type { ProjectPage, ProjectTask } from '@/data/projects'
import { discordOn } from '@/lib/discord'
import { env } from '@/lib/env'
import { dueLabel, eventDayLabel, firstNameOf, minutesLabel } from '@/lib/format'
import {
  allTasksPath,
  applyPath,
  groupPath,
  managePath,
  newProjectPath,
  profilePath,
  stepFormPath,
  stepPath,
  taskFormPath,
  TEMPLATES_PATH,
} from '@/lib/links'
import { DiscordNotice } from './discord'
import { EventMark, KIND } from './group-cards'
import { HubFrame, type Tab } from './hub-frame'
import { Icon } from './icon'
import { Act, DiscordBar, Foot, Leave, Pending } from './joining'
import { Markdown } from './markdown'
import { ProjectBadge } from './project-card'
import {
  Block,
  button,
  Crumb,
  HiddenBadge,
  MetaItem,
  MetaList,
  PageHead,
  PersonList,
  textLink,
  WaitingCount,
} from './ui'

// A project's page (P 15; rules 30 and 31; Spec 21.3), the same for everyone who may open it:
// the description and what its creator expects, then the instructions (its members'), a
// quest's steps or a collab's tasks, each opening its own page, its resources, and a collab's
// members. What differs is what one can do, and all of it follows from the data
// (`ProjectPage`): a member marks steps done, takes tasks and has the Discord channel; whoever
// is not in it has the one way in (`way`); its creator invites people while it is unlisted,
// asks to list it, and ends it at the foot; a template, which nobody is in, is read here by
// everyone it shows to, who starts a project from it. The link back leads to its team, where
// it has one, and a template's to the templates on Resources, the tab it stands under (since
// 2026-11-28: its pages are below /templates/).
// Whoever manages it gets Manage beside it, with the number of applications that wait, and
// while it runs "Add a step" or "Add a task" below the list (Spec 14.1). Nothing here asks who
// the person is.

export function ProjectView({
  person,
  project,
  discord,
}: {
  person: Person
  project: ProjectPage
  /** How "Connect Discord" ended, from the query. */
  discord?: string | string[]
}) {
  const isMember = project.membership === 'member'
  const progress = progressOf(project.steps)
  const reviewer = project.lead ?? project.creator
  return (
    <HubFrame person={person} tab={tabOf(project)}>
      <Crumb
        href={
          project.template ? TEMPLATES_PATH : project.team ? groupPath(project.team) : '/projects'
        }
        aside={
          project.canManage && (
            <Link
              href={managePath(project)}
              className={`${button.tool} gap-2`}
              data-testid="manage"
            >
              Manage <WaitingCount count={project.waiting} />
            </Link>
          )
        }
      >
        {project.template ? 'Templates' : project.team ? project.team.name : 'Projects'}
      </Crumb>
      <PageHead
        // A member of a quest reads how far they are in the red chip: the head has no red
        // button for them, and their next step is named in the list alone.
        eyebrow={
          isMember && progress.of > 0 ? (
            <span data-testid="progress">
              {KIND[project.kind]} · {progress.done} of {progress.of} done
            </span>
          ) : (
            KIND[project.kind]
          )
        }
        title={project.name}
        badge={
          <>
            <ProjectBadge project={project} joined />
            <HiddenBadge hidden={project.hidden} />
          </>
        }
        action={<MainAction project={project} />}
      >
        <MetaList>
          {project.nextEvent && !project.ended && (
            <MetaItem icon="calendar">
              <span data-testid="next-event">
                Next event: <strong>{eventDayLabel(project.nextEvent)}</strong>
              </span>
            </MetaItem>
          )}
          {project.commitment && <MetaItem icon="clock">{project.commitment}</MetaItem>}
          {project.team && (
            <MetaItem icon="users">
              <Link href={groupPath(project.team)} className={textLink} data-testid="team">
                {project.team.name}
              </Link>
            </MetaItem>
          )}
          {reviewer && (
            <MetaItem icon="user">
              {project.lead ? 'Led by' : 'Started by'}{' '}
              <Link href={profilePath(reviewer.id)} className={textLink} data-testid="creator">
                {reviewer.name}
              </Link>
            </MetaItem>
          )}
        </MetaList>
        {project.listing && project.invites && (
          <p className="mt-4" data-testid="waits-for-approval">
            Until the core team approves it, only you and the people you invite see it.
          </p>
        )}
        {project.membership === 'pending' && (
          <Pending slug={project.slug} reviewer={reviewer?.name} />
        )}
        {project.discord && discordOn() && (
          <DiscordBar person={person} channel={project.discord} back={groupPath(project)} />
        )}
        <DiscordNotice status={discord} />
      </PageHead>

      <div data-testid="about">
        {project.description && <Markdown>{project.description}</Markdown>}
        {project.expectations && (
          <Block
            title={reviewer ? `What ${firstNameOf(reviewer.name)} expects` : 'What we expect'}
            testId="expectations"
          >
            <div className="border-l-4 border-blue py-1 pl-[18px]">
              <Markdown>{project.expectations}</Markdown>
            </div>
          </Block>
        )}
      </div>

      {project.instructions && (
        <Block title="Instructions" testId="instructions">
          <Markdown>{project.instructions}</Markdown>
        </Block>
      )}
      {project.kind === 'quest' ? <Steps project={project} /> : <Tasks project={project} />}
      {project.resources && (
        <Block title="Resources" testId="resources">
          <Markdown>{project.resources}</Markdown>
        </Block>
      )}
      {project.members && project.members.length > 0 && (
        <Block title="Members" testId="members">
          <PersonList
            people={project.members.map((member) => ({
              ...member,
              href: profilePath(member.id),
            }))}
          />
        </Block>
      )}

      {(project.leave || project.canList || project.canEnd) && (
        <div className="mt-12 flex flex-col gap-4">
          {project.leave && (
            <Leave
              action={leaveGroup}
              what="project"
              name={project.name}
              slug={project.slug}
              lead={project.leave === 'lead'}
              admin={person.isAdmin}
            />
          )}
          {project.canList && (
            <Foot summary="List it for everyone" testId="list">
              <p>
                Needs the core team’s approval. Until then only you and the people you invite see
                it.
              </p>
              <Act action={askListing} slug={project.slug} testId="list-confirm">
                Send request
              </Act>
            </Foot>
          )}
          {project.canEnd && (
            <Foot summary="End project" testId="end">
              <p>It moves to Past projects. Nothing is deleted.</p>
              <div className="flex flex-wrap gap-3">
                <Act action={endProject} slug={project.slug} how="done" testId="end-done">
                  Set to Done
                </Act>
                <Act
                  action={endProject}
                  slug={project.slug}
                  how="cancelled"
                  className={button.danger}
                  testId="end-cancelled"
                >
                  Set to Cancelled
                </Act>
              </div>
            </Foot>
          )}
        </div>
      )}
    </HubFrame>
  )
}

/**
 * The one main action, beside the title (P 15.3), for whoever is not in the project: Join with
 * one click; "Apply to join", as its creator set, to its apply page; "Join the team first" on
 * a team's project, for whoever is not in the team; for an admin Join where others apply (rule
 * 17). A member has none: a quest names their next step in its list. Except the creator of a
 * project that is not listed, who gives its address to the people who may see it (Spec 14.3).
 * A template, which nobody is in, has "Use this template" for everyone who opens it: "Create a
 * project" with it picked (the vault's project ",get protest project template live on the
 * hub", Spec 14.5).
 */
function MainAction({ project }: { project: ProjectPage }) {
  const wide = `${button.primary} min-w-[150px]`
  if (project.template) {
    return (
      <Link href={newProjectPath(project)} className={wide} data-testid="use-template">
        Use this template
      </Link>
    )
  }
  if (project.invites) {
    return (
      <details className="relative" data-testid="invite">
        <summary className={`${wide} list-none [&::-webkit-details-marker]:hidden`}>
          Invite people
        </summary>
        <div className="panel mt-3 p-4 shadow-lg sm:absolute sm:right-0 sm:z-[5] sm:w-[420px]">
          <label htmlFor="invite-link" className="text-[15px] font-bold">
            Link to this project
          </label>
          <input
            id="invite-link"
            readOnly
            value={`${env.BETTER_AUTH_URL}${groupPath(project)}`}
            className="input-box mt-1.5 w-full px-3 py-2.5"
            data-testid="invite-link"
          />
        </div>
      </details>
    )
  }
  if (project.way === 'team' && project.team) {
    return (
      <Link href={groupPath(project.team)} className={wide} data-testid="join-team">
        Join the team first
      </Link>
    )
  }
  if (project.way === 'apply') {
    return (
      <Link href={applyPath(project)} className={wide} data-testid="apply">
        Apply to join
      </Link>
    )
  }
  if (project.way === 'join' || project.way === 'admin') {
    return (
      <Act
        action={project.way === 'admin' ? joinAsAdmin : join}
        slug={project.slug}
        className={wide}
        testId="join"
      >
        Join
      </Act>
    )
  }
  return null
}

/**
 * A quest's steps with their times, each opening its page (P 15.1). A member sees their
 * progress: the done marks, and the next step highlighted with Start. An event has its
 * calendar mark and its day below its title, and RSVP in place of Start; a workshop says that
 * there is a recording too. An event whose day has passed says "Past event", and is nobody's
 * next step; nor is the optional step (Get started's that connects Discord: Spec 14.2), which
 * says so below its title and counts for nothing in the bar (`progressOf`). Below them "Add a
 * step" for whoever manages it (`Add`).
 */
function Steps({ project }: { project: ProjectPage }) {
  const { steps } = project
  const isMember = project.membership === 'member'
  const title = isMember ? 'Your steps' : 'Steps'
  const add = addsTo(project) ? (
    <Add href={stepFormPath(project, undefined, true)} testId="add-step">
      Add a step
    </Add>
  ) : null
  if (steps.length === 0) {
    return add ? (
      <Block title={title} id="steps" testId="steps">
        {add}
      </Block>
    ) : null
  }
  const progress = progressOf(steps)
  const next = isMember && !project.ended ? progress.next : null
  const percent = progress.of > 0 ? Math.round((100 * progress.done) / progress.of) : 100

  return (
    <Block title={title} id="steps" testId="steps">
      {isMember && (
        <div
          className="mb-3 h-2 overflow-hidden rounded-full bg-line"
          role="img"
          aria-label={`${progress.done} of ${progress.of} done`}
        >
          <span className="block h-full bg-ink" style={{ width: `${percent}%` }} />
        </div>
      )}
      <ol className={`panel overflow-hidden ${add ? 'mb-4' : ''}`}>
        {steps.map((step, index) => {
          const isDone = isMember && step.done
          const isNext = step.id === next?.id
          const isWorkshop = step.isEvent && step.recordingUrl !== null
          const rsvp = step.isEvent && !isWorkshop
          const mark = isNext
            ? 'border-blue text-blue'
            : isDone
              ? 'border-ink text-ink'
              : 'border-line-strong text-muted'
          const day = !step.isEvent
            ? null
            : isWorkshop
              ? step.day && step.upcoming
                ? `${eventDayLabel(step.day)}, or the recording`
                : 'Recording'
              : step.past
                ? 'Past event'
                : step.day && eventDayLabel(step.day)
          return (
            <li
              key={step.id}
              className={`relative flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${isNext ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
              data-testid={isNext ? 'step-next' : isDone ? 'step-done' : 'step'}
            >
              <span
                className={`grid size-7 flex-none place-items-center rounded-full border-2 bg-paper text-sm font-extrabold ${mark}`}
              >
                {isDone ? <Icon name="check" /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                {isNext && (
                  <span className="block text-xs font-extrabold tracking-[0.07em] text-blue uppercase">
                    Up next
                  </span>
                )}
                <Link
                  href={stepPath(project, index + 1)}
                  className={`font-bold after:absolute after:inset-0 hover:underline ${isNext ? 'text-[19px]' : 'text-[17px]'} ${isDone ? 'text-muted' : ''}`}
                >
                  {step.isEvent && <EventMark />}
                  {step.title}
                </Link>
                {day && !isDone && (
                  <span
                    className={`block text-[15px] ${step.past ? 'text-muted' : 'font-semibold'}`}
                    data-testid="event-day"
                  >
                    {day}
                  </span>
                )}
                {step.optional && (
                  <span className="block text-[15px] text-muted" data-testid="step-optional">
                    Optional
                  </span>
                )}
                {isNext && (
                  <span
                    className="mt-2.5 flex w-fit items-center gap-1.5 rounded-control bg-red px-3.5 py-1.5 text-[15px] font-bold text-paper"
                    aria-hidden="true"
                  >
                    {rsvp ? 'RSVP' : 'Start'} <Icon name="right" />
                  </span>
                )}
              </div>
              <span className="flex-none pt-[3px] text-sm text-muted">
                {isDone
                  ? rsvp
                    ? 'RSVPed'
                    : 'Done'
                  : step.minutes !== null && minutesLabel(step.minutes)}
              </span>
            </li>
          )
        })}
      </ol>
      {add}
    </Block>
  )
}

/**
 * A collab's tasks (P 15.2), each with who has it, or "Open", and whether it is done or else
 * the day it is due (since 2026-11-28), each opening its own page (components/task-view.tsx),
 * where a member takes it and whoever has it marks it done. A member's own that is not done
 * stands out, as their next step does. A template's, which are nobody's, have none of that:
 * their numbers stand in their marks, as a quest's steps' do (since 2026-11-28). Below them
 * "Add a task" for whoever manages it (`Add`), and the way to all of them in full on one page
 * (since 2026-11-28, the vault's project ",get protest project template live on the hub", Spec
 * 19: `allTasksPath`).
 */
function Tasks({ project }: { project: ProjectPage }) {
  const add = addsTo(project) ? (
    <Add href={taskFormPath(project, undefined, true)} testId="add-task">
      Add a task
    </Add>
  ) : null
  if (project.tasks.length === 0) {
    return add ? (
      <Block title="Tasks" id="tasks" testId="tasks">
        {add}
      </Block>
    ) : null
  }
  return (
    <Block title="Tasks" id="tasks" testId="tasks">
      <ul className="mb-4 panel overflow-hidden">
        {project.tasks.map((task, index) => {
          const toDo = task.mine && !task.done && !project.ended
          // A template's task is nobody's and not done: no status, its number in its mark.
          const done = task.done && !project.template
          return (
            <li
              key={task.id}
              className={`relative flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${toDo ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
              data-testid={
                done ? 'task-done' : task.assignee || project.template ? 'task' : 'task-open'
              }
            >
              <span
                className={`grid size-7 flex-none place-items-center rounded-full border-2 bg-paper ${done ? 'border-ink text-ink' : 'border-line-strong'} ${project.template ? 'text-sm font-extrabold text-muted' : ''}`}
              >
                {project.template ? index + 1 : done && <Icon name="check" />}
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  href={stepPath(project, index + 1)}
                  className={`text-[17px] font-bold after:absolute after:inset-0 hover:underline ${done ? 'text-muted' : ''}`}
                >
                  {task.title}
                </Link>
                {!project.template && <TaskFacts task={task} />}
              </div>
            </li>
          )
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {add}
        <Link href={allTasksPath(project)} className={textLink} data-testid="all-tasks">
          All tasks on one page
        </Link>
      </div>
    </Block>
  )
}

/**
 * Below a task's title: who has it ("You", their name, or "Open"), and whether it is done or
 * else the day it is due.
 */
export function TaskFacts({ task }: { task: ProjectTask }) {
  return (
    <p className="text-[15px] text-muted">
      {task.assignee ? (
        task.mine ? (
          'You'
        ) : (
          task.assignee.name
        )
      ) : (
        <span className="text-xs font-extrabold tracking-[0.07em] text-red uppercase">Open</span>
      )}
      {task.done ? ' · Done' : task.due && ` · ${dueLabel(task.due)}`}
    </p>
  )
}

/**
 * The tab a project's pages stand under: a template's under Resources, which lists it (the
 * vault's project ",get protest project template live on the hub", Spec 14; since 2026-11-28).
 */
export function tabOf(project: { template: boolean }): Tab {
  return project.template ? 'resources' : 'projects'
}

/**
 * Whether the page has "Add a step" or "Add a task": for whoever manages the project (Spec
 * 14.1), while it runs, as its Manage has a collab's tasks (rule 45).
 */
function addsTo(project: ProjectPage): boolean {
  return project.canManage && !project.ended
}

/**
 * "Add a step" or "Add a task": the form of a new one in Manage, which leads back to this
 * page, where it stands at the end of the list. In ink, as Manage's own are (rule 5).
 */
function Add({ href, testId, children }: { href: string; testId: string; children: string }) {
  return (
    <Link href={href} className={button.tool} data-testid={testId}>
      {children}
    </Link>
  )
}
