import Link from 'next/link'
import type { ReactNode } from 'react'
import {
  askListing,
  endProject,
  join,
  joinAsAdmin,
  leaveGroup,
  markTaskDone,
  takeTask,
  undoTaskDone,
  withdrawApplication,
} from '@/app/projects/actions'
import type { Person } from '@/data/people'
import type { ProjectPage } from '@/data/projects'
import { discordLink, discordOn } from '@/lib/discord'
import { env } from '@/lib/env'
import { eventDayLabel, firstNameOf, minutesLabel } from '@/lib/format'
import { applyPath, groupPath, managePath, profilePath, stepPath } from '@/lib/links'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from './discord'
import { EventMark, KIND } from './group-cards'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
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
  quietAction,
  textLink,
  WaitingCount,
} from './ui'

// A project's page (P 15; rules 30 and 31), the same for everyone who may open it: the
// description, then a quest's steps or a collab's tasks and members, and its resources. What
// differs is what one can do, and all of it follows from the data (`ProjectPage`): a member
// marks steps done, takes tasks and has the Discord channel; whoever is not in it has the one
// way in (`way`); its creator invites people while it is unlisted, asks to list it, and ends
// it at the foot. Whoever manages it gets Manage beside the link back, with the number of
// applications that wait. Nothing here asks who the person is.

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
  const done = project.steps.filter((step) => step.done).length
  const reviewer = project.lead ?? project.creator
  return (
    <HubFrame person={person} tab="projects">
      <Crumb
        href={project.ended ? '/projects/past' : '/projects'}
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
        {project.ended ? 'Past projects' : 'Projects'}
      </Crumb>
      <PageHead
        // A member of a quest reads how far they are in the red chip: the head has no red
        // button for them, and their next step is named in the list alone.
        eyebrow={
          isMember && project.steps.length > 0 ? (
            <span data-testid="progress">
              {KIND[project.kind]} · {done} of {project.steps.length} done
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

      {project.kind === 'quest' ? (
        <Steps project={project} />
      ) : (
        <>
          <Tasks project={project} />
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
        </>
      )}
      {project.instructions && (
        <Block title="Instructions" testId="instructions">
          <Markdown>{project.instructions}</Markdown>
        </Block>
      )}
      {project.resources && (
        <Block title="Resources" testId="resources">
          <Markdown>{project.resources}</Markdown>
        </Block>
      )}

      {(project.leave || project.canList || project.canEnd) && (
        <div className="mt-12 flex flex-col gap-4">
          {project.leave && <Leave project={project} admin={person.isAdmin} />}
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

type Action = (formData: FormData) => Promise<void>

/** A button that does one thing to the project at `slug`: a form of its own. */
function Act({
  action,
  slug,
  how,
  className = button.secondary,
  testId,
  children,
}: {
  action: Action
  slug: string
  how?: string
  className?: string
  testId: string
  children: ReactNode
}) {
  return (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      {how && <input type="hidden" name="how" value={how} />}
      <button className={className} data-testid={testId}>
        {children}
      </button>
    </form>
  )
}

/** At the foot of the page: a quiet line that opens what it does, so that no click does it alone. */
function Foot({
  summary,
  testId,
  children,
}: {
  summary: string
  testId: string
  children: ReactNode
}) {
  return (
    <details data-testid={testId}>
      <summary className={quietAction}>{summary}</summary>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </details>
  )
}

/**
 * The one main action, beside the title (P 15.3), for whoever is not in the project: Join with
 * one click; "Apply to join", as its creator set, to its apply page; "Join the team first" on
 * a team's project, for whoever is not in the team; for an admin Join where others apply (rule
 * 17). A member has none: a quest names their next step in its list. Except the creator of a
 * project that is not listed, who gives its address to the people who may see it (Spec 14.3).
 */
function MainAction({ project }: { project: ProjectPage }) {
  const wide = `${button.primary} min-w-[150px]`
  if (project.invites) {
    return (
      <details className="relative" data-testid="invite">
        <summary className={`${wide} list-none [&::-webkit-details-marker]:hidden`}>
          Invite people
        </summary>
        <div className="mt-3 border-2 border-ink bg-paper p-4 sm:absolute sm:right-0 sm:z-[5] sm:w-[420px]">
          <label htmlFor="invite-link" className="text-[15px] font-bold">
            Link to this project
          </label>
          <input
            id="invite-link"
            readOnly
            value={`${env.BETTER_AUTH_URL}${groupPath(project)}`}
            className="mt-1.5 w-full border-2 border-ink bg-white px-3 py-2.5"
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

/** What follows a sent application, until whoever manages the project has decided. */
function Pending({ slug, reviewer }: { slug: string; reviewer?: string }) {
  return (
    <section
      className="mt-[22px] border-2 border-ink bg-paper p-[18px] sm:px-6 sm:py-5"
      data-testid="pending"
    >
      <p>
        {reviewer ? firstNameOf(reviewer) : 'The core team'} usually reviews applications within two
        days.
      </p>
      <details className="mt-3" data-testid="withdraw">
        <summary className={quietAction}>Withdraw application</summary>
        <div className="mt-3">
          <Act
            action={withdrawApplication}
            slug={slug}
            className={button.danger}
            testId="withdraw-confirm"
          >
            Withdraw
          </Act>
        </div>
      </details>
    </section>
  )
}

/**
 * The Discord channel a member has (Spec 17): the project's own where it is listed for
 * everyone, its team's on a team's project. One bar in Discord's blurple: "Connect Discord"
 * with the line on what Discord asks, until the person has connected; then the way to the
 * channel.
 */
function DiscordBar({
  person,
  channel,
  back,
}: {
  person: Person
  channel: NonNullable<ProjectPage['discord']>
  back: string
}) {
  const connected = person.discordUserId !== null
  return (
    <section
      className="mt-[22px] flex flex-wrap items-center justify-between gap-x-5 gap-y-3 bg-[#5865F2] px-[18px] py-4 text-white sm:px-6"
      data-testid="discord"
    >
      <div className="min-w-0 flex-1 basis-[260px]">
        <p className="text-xl leading-tight font-extrabold">{channel.name} on Discord</p>
        {!connected && <DiscordConsent className="mt-1 text-white/85" />}
      </div>
      {connected ? (
        <a
          href={discordLink(channel.channelId)}
          target="_blank"
          rel="noopener noreferrer"
          className={`${button.onDiscord} min-w-[150px]`}
          data-testid="open-discord"
        >
          {channel.channelId ? 'Open channel' : 'Open Discord'}
        </a>
      ) : (
        <ConnectDiscord back={back} className={button.onDiscord} />
      )}
    </section>
  )
}

/**
 * Leave, at the foot of the page (rule 21): it opens the button that takes the person out.
 * Its lead leaves only once someone else leads it, and is told how.
 */
function Leave({ project, admin }: { project: ProjectPage; admin: boolean }) {
  return (
    <Foot summary="Leave project" testId="leave">
      {project.leave === 'lead' ? (
        <p data-testid="leave-lead">
          You lead {project.name}.{' '}
          {admin
            ? 'To leave, name another lead in Manage first.'
            : 'Before you can leave, someone else has to take over. Write to us with the Feedback button in the corner of this page.'}
        </p>
      ) : (
        <Act
          action={leaveGroup}
          slug={project.slug}
          className={button.danger}
          testId="leave-confirm"
        >
          Leave
        </Act>
      )}
    </Foot>
  )
}

/**
 * A quest's steps with their times, each opening its page (P 15.1). A member sees their
 * progress: the done marks, and the next step highlighted with Start. An event has its
 * calendar mark and its day below its title, and RSVP in place of Start; a workshop says that
 * there is a recording too. An event whose day has passed says "Past event", and is nobody's
 * next step.
 */
function Steps({ project }: { project: ProjectPage }) {
  const { steps } = project
  if (steps.length === 0) return null
  const isMember = project.membership === 'member'
  const done = steps.filter((step) => step.done).length
  const next = isMember && !project.ended ? steps.find((step) => !step.done && !step.past) : null
  const percent = Math.round((100 * done) / steps.length)

  return (
    <Block title={isMember ? 'Your steps' : 'Steps'} testId="steps">
      {isMember && (
        <div className="mb-3 h-2 bg-line" role="img" aria-label={`${done} of ${steps.length} done`}>
          <span className="block h-full bg-ink" style={{ width: `${percent}%` }} />
        </div>
      )}
      <ol className="border-2 border-ink bg-paper">
        {steps.map((step, index) => {
          const isDone = isMember && step.done
          const isNext = step.id === next?.id
          const isWorkshop = step.isEvent && step.recordingUrl !== null
          const rsvp = step.isEvent && !isWorkshop
          const mark = isDone || isNext ? 'border-blue text-blue' : 'border-[#9a9b9f] text-muted'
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
                className={`grid size-7 flex-none place-items-center border-2 bg-white text-sm font-extrabold ${mark}`}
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
                {isNext && (
                  <span
                    className="mt-2.5 flex w-fit items-center gap-1.5 bg-red px-3.5 py-1.5 text-[15px] font-bold text-white"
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
    </Block>
  )
}

/**
 * A collab's tasks (P 15.2): each with who has it, or "Open", and whether it is done. A member
 * takes an open one; whoever has one marks it done, or not done again. Nothing changes once
 * the project has ended.
 */
function Tasks({ project }: { project: ProjectPage }) {
  if (project.tasks.length === 0) return null
  const runs = !project.ended
  const isMember = project.membership === 'member'
  return (
    <Block title="Tasks" testId="tasks">
      <ul className="border-2 border-ink bg-paper">
        {project.tasks.map((task) => {
          const toDo = task.mine && !task.done && runs
          return (
            <li
              key={task.id}
              className={`flex items-start gap-3.5 border-line px-4 py-3.5 not-first:border-t ${toDo ? 'bg-blue-tint shadow-[inset_6px_0_0_var(--color-blue)]' : ''}`}
              data-testid={task.done ? 'task-done' : task.assignee ? 'task' : 'task-open'}
            >
              <span
                className={`grid size-7 flex-none place-items-center border-2 bg-white ${task.done ? 'border-blue text-blue' : 'border-[#9a9b9f]'}`}
              >
                {task.done && <Icon name="check" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-[17px] font-bold ${task.done ? 'text-muted' : ''}`}>
                  {task.title}
                </p>
                <p className="text-[15px] text-muted">
                  {task.assignee ? (
                    <Link href={profilePath(task.assignee.id)} className="hover:underline">
                      {task.mine ? 'You' : task.assignee.name}
                    </Link>
                  ) : (
                    <span className="text-xs font-extrabold tracking-[0.07em] text-red uppercase">
                      Open
                    </span>
                  )}
                  {task.done && ' · Done'}
                </p>
                {runs && isMember && !task.assignee && !task.done && (
                  <TaskAct action={takeTask} task={task.id} testId="take-task">
                    Take this task
                  </TaskAct>
                )}
                {toDo && (
                  <TaskAct action={markTaskDone} task={task.id} testId="task-mark-done">
                    <Icon name="check" /> Mark done
                  </TaskAct>
                )}
                {runs && task.mine && task.done && (
                  <TaskAct
                    action={undoTaskDone}
                    task={task.id}
                    className={quietAction}
                    testId="task-undo"
                  >
                    Undo
                  </TaskAct>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </Block>
  )
}

/** A task's own small button, in ink: a page may have many. */
function TaskAct({
  action,
  task,
  className = button.tool,
  testId,
  children,
}: {
  action: Action
  task: string
  className?: string
  testId: string
  children: ReactNode
}) {
  return (
    <form action={action} className="mt-2.5">
      <input type="hidden" name="task" value={task} />
      <button className={className} data-testid={testId}>
        {children}
      </button>
    </form>
  )
}
