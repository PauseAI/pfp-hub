import Link from 'next/link'
import { notFound } from 'next/navigation'
import { markDone, undoDone } from '@/app/projects/actions'
import { progressOf } from '@/data/groups'
import { getDiscussion } from '@/data/messages'
import type { Person } from '@/data/people'
import type { ProjectPage, ProjectTask } from '@/data/projects'
import { discordOn } from '@/lib/discord'
import { didThisLabel, EVERYONE, eventDayLabel, minutesLabel, webLink } from '@/lib/format'
import type { Kept } from '@/lib/kept'
import { groupPath, isHubPage, repliesPath, taskFormPath, taskPath } from '@/lib/links'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from './discord'
import { TaskDiscussion, zoneOf } from './messages/view'
import { KeptTexts, Refused, TextArea } from './form'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { Markdown } from './markdown'
import { SizeCheck } from './size-check'
import { tabOf } from './project-view'
import { TaskView, type DiscussionOnPage } from './task-view'
import { Crumb } from './crumb'
import { button, DoneLine, MetaItem, MetaList, PageHead, quietAction } from './ui'

// The page at a project's or a template's n-th place, its address's last part (`number`, from
// 1: app/projects/[slug]/[number], app/templates/[slug]/[number]): a task's page, of a task for
// people `TaskView` (components/task-view.tsx), of a task for everyone the one below (P 15.1;
// Spec 14.2; until 2026-12-10 a quest's step's: the vault's item "consider revamping projects
// so it's not project level quest vs collab but task level", Spec 3 and 4), for whoever may
// open it: "Everyone" as who does it, the how-to, where its links stand, a button where it has
// one (a task of Get started; an event's RSVP), and for a member Mark done, which marks it done
// for them alone: it then says "You did this" on that line, with Undo, and offers their next
// one below. Whoever manages the project gets Edit, the task's form in Manage, while it runs.
// An event says so below its title, with its day; its button is RSVP, and marking it done says
// that one has RSVPed; once its day has passed it says "Past event" and offers neither. A
// workshop is an event with its recording beside RSVP, and is done after its day too. A task
// that asks for a report has its question with a field, and "Send report" marks it done. The
// task whose action is "Connect Discord" is done by connecting (where Discord is off, by Mark
// done, like any). A report that was not saved comes back in its field, or, where the task can
// no longer be marked, to copy (`kept`, lib/kept.ts). Every task's page has its discussion for
// whoever opens its project's channel (data/messages.ts, `getDiscussion`), which `discussion`
// opens, `replies` shows from where "Show earlier replies" led, and `edit` has a message of
// open to edit; `now` is the moment the page was asked for, before anything was read, from
// which its signal asks what changed; `back`: the conversation a task's page was opened from,
// which its way back leads to.
export async function TaskPage({
  person,
  project,
  number,
  discord,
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
  /** How "Connect Discord" ended, from the query. */
  discord?: string | string[]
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
  if (!task.everyone) {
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
  return (
    <EveryoneTaskView
      person={person}
      project={project}
      task={task}
      number={index + 1}
      discord={discord}
      kept={kept}
      back={back}
      discussion={onPage}
    />
  )
}

/** A task for everyone's page (`TaskPage`). */
function EveryoneTaskView({
  person,
  project,
  task,
  number,
  discord,
  kept,
  back,
  discussion,
}: {
  person: Person
  project: ProjectPage
  task: ProjectTask
  number: number
  discord?: string | string[]
  kept?: Kept | null
  back: string | null
  discussion: DiscussionOnPage | null
}) {
  const isMember = project.membership === 'member'
  const isDone = isMember && task.done
  const isWorkshop = task.isEvent && task.recordingUrl !== null
  const connects = task.connectsDiscord && discordOn()
  const canMark = isMember && !project.ended && !task.done && !task.past && !connects
  const asksReport = task.reportQuestion !== ''
  const { next } = progressOf(project.tasks)
  const recording = webLink(task.recordingUrl)
  const here = taskPath(project, number)
  const taskId = <input type="hidden" name="task" value={task.id} />
  const act = !isDone && !task.past && (
    <TaskAction task={task} back={here} connected={person.discordUserId !== null} />
  )

  const actions = (
    <div className="mt-8 border-t border-line pt-6" data-testid="task-actions">
      {isDone ? (
        <DoneLine
          label={didThisLabel(task)}
          undo={
            !project.ended &&
            !(task.connectsDiscord && person.discordUserId !== null) && (
              <form action={undoDone}>
                {taskId}
                <button className={`${quietAction} min-h-11 px-1.5`} data-testid="undo">
                  Undo
                </button>
              </form>
            )
          }
          next={
            next &&
            !project.ended && (
              <Link
                href={taskPath(project, project.tasks.indexOf(next) + 1)}
                className={button.primary}
                data-testid="next-task"
              >
                Next: {next.title} <Icon name="right" />
              </Link>
            )
          }
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {act}
          {recording && (
            <a
              href={recording.href}
              target="_blank"
              rel="noopener noreferrer"
              className={button.secondary}
              data-testid="recording"
            >
              Watch the recording <Icon name="external" />
            </a>
          )}
          {canMark && (
            <MarkDone form={!asksReport && taskId} main={!act}>
              <Icon name="check" />{' '}
              {asksReport
                ? 'Send report'
                : task.isEvent && !isWorkshop
                  ? 'I’ve RSVPed'
                  : 'Mark done'}
            </MarkDone>
          )}
        </div>
      )}
    </div>
  )
  const shows = isDone || canMark || Boolean(act) || recording !== null

  return (
    <HubFrame
      person={person}
      tab={tabOf(project)}
      reading={discussion?.talk.thread?.first.id ?? null}
    >
      <Crumb
        href={back ?? groupPath(project)}
        aside={
          project.canManage &&
          !project.ended && (
            <Link href={taskFormPath(project, task.id)} className={button.tool} data-testid="edit">
              Edit
            </Link>
          )
        }
      >
        {back ? 'Messages' : project.name}
      </Crumb>
      <PageHead title={task.title}>
        <MetaList>
          <MetaItem>
            Task {number} of {project.tasks.length}
          </MetaItem>
          <MetaItem icon="users">
            <span data-testid="task-people">
              {EVERYONE}
              {task.optional && ' · Optional'}
            </span>
          </MetaItem>
          {task.isEvent && (
            <MetaItem icon="calendar">
              {isWorkshop ? 'Workshop' : task.past ? 'Past event' : 'Event'}
              {task.day && task.upcoming && ` · ${eventDayLabel(task.day)}`}
            </MetaItem>
          )}
          {task.minutes !== null && <MetaItem icon="clock">{minutesLabel(task.minutes)}</MetaItem>}
        </MetaList>
        {task.connectsDiscord && <DiscordNotice status={discord} />}
      </PageHead>
      {task.body && (
        <div data-testid="how-to">
          <Markdown>{task.body}</Markdown>
        </div>
      )}
      {isDone && task.report && (
        <div className="mt-9 border-l-4 border-blue pl-4" data-testid="own-report">
          <p className="text-[17px] font-bold">{task.reportQuestion}</p>
          <p className="mt-1.5 whitespace-pre-wrap">{task.report}</p>
        </div>
      )}
      {connects && !isDone && isMember && <DiscordConsent />}
      {asksReport && canMark ? (
        <form action={markDone}>
          {taskId}
          <div className="mt-9 flex flex-col gap-5">
            <Refused kept={kept} />
            <SizeCheck />
            <div className="border-l-4 border-blue pl-4">
              <TextArea
                name="report"
                label={task.reportQuestion}
                defaultValue=""
                kept={kept}
                rows={4}
                required
                testId="report"
              />
            </div>
          </div>
          {actions}
        </form>
      ) : (
        <>
          {kept && (
            <div className="mt-9">
              <KeptTexts kept={kept} fields={{ report: task.reportQuestion }} />
            </div>
          )}
          {shows && actions}
        </>
      )}
      {discussion && (
        <TaskDiscussion
          discussion={discussion.talk}
          task={task}
          person={person}
          now={discussion.now}
          zone={discussion.zone}
          here={discussion.here}
          earlier={discussion.earlier}
          open={discussion.open}
          edit={discussion.edit}
        />
      )}
    </HubFrame>
  )
}

/**
 * Mark done: a form of its own with the task's id (`form`), or, on a task that asks for a
 * report, the button of the form around it. `main`: no other button stands beside it.
 */
function MarkDone({
  form,
  main,
  children,
}: {
  form: React.ReactNode
  main: boolean
  children: React.ReactNode
}) {
  const mark = (
    <button className={main ? button.primary : button.secondary} data-testid="mark-done">
      {children}
    </button>
  )
  return form ? (
    <form action={markDone}>
      {form}
      {mark}
    </form>
  ) : (
    mark
  )
}

/**
 * The button of a task for everyone (Spec 14.2): of a task of Get started, Discord's own, which
 * is what does the task (rule 37), a page of the hub, or a link out of it; of an event its RSVP,
 * while its day has not passed. Null where it has none: any other task's links stand in its
 * how-to.
 */
function TaskAction({
  task,
  back,
  connected,
}: {
  task: ProjectTask
  back: string
  connected: boolean
}) {
  if (task.connectsDiscord) {
    return discordOn() && !connected ? <ConnectDiscord back={back} /> : null
  }
  const label = task.actionLabel
  if (task.actionUrl && isHubPage(task.actionUrl)) {
    return (
      <Link href={task.actionUrl} className={button.primary} data-testid="task-action">
        {label || 'Open'} <Icon name="right" />
      </Link>
    )
  }
  const link = webLink(task.actionUrl)
  // An event's day has passed: nothing to RSVP to. A workshop keeps its recording.
  if (!link || (task.isEvent && task.day !== null && !task.upcoming)) return null
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className={button.primary}
      data-testid="task-action"
    >
      {label || (task.isEvent ? 'RSVP' : `Open ${link.host}`)} <Icon name="external" />
    </a>
  )
}
