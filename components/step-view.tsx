import Link from 'next/link'
import { notFound } from 'next/navigation'
import { markDone, undoDone } from '@/app/projects/actions'
import { progressOf } from '@/data/groups'
import { getDiscussion } from '@/data/messages'
import type { Person } from '@/data/people'
import type { ProjectPage, ProjectStep } from '@/data/projects'
import { discordOn } from '@/lib/discord'
import { eventDayLabel, minutesLabel, webLink } from '@/lib/format'
import type { Kept } from '@/lib/kept'
import { groupPath, isHubPage, repliesPath, stepFormPath, stepPath } from '@/lib/links'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from './discord'
import { zoneOf } from './messages/view'
import { KeptTexts, Refused, TextArea } from './form'
import { HubFrame } from './hub-frame'
import { Icon } from './icon'
import { Markdown } from './markdown'
import { SizeCheck } from './size-check'
import { tabOf } from './project-view'
import { TaskView } from './task-view'
import { Crumb } from './crumb'
import { button, DoneLine, MetaItem, MetaList, PageHead, quietAction } from './ui'

// The page at a project's or a template's n-th place, its address's last part (`number`, from
// 1: app/projects/[slug]/[step], app/templates/[slug]/[step]): of a collab a task's page
// (components/task-view.tsx), of a quest a step's (P 15.1; Spec 14.2), for whoever may open
// it: the how-to, where its links stand, a button where it has one (a step of Get started; an
// event's RSVP), and for a member Mark done; a step marked done says so on that line, with
// Undo, and offers the next one below. Whoever manages the quest gets Edit, the step's form in
// Manage.
// An event says so below its title, with its day; its button is RSVP, and marking it done says
// that one has RSVPed; once its day has passed it says "Past event" and offers neither. A
// workshop is an event with its recording beside RSVP, and is done after its day too. A step
// that asks for a report has its question with a field, and "Send report" marks it done. The
// step whose action is "Connect Discord" is done by connecting (where Discord is off, by Mark
// done, like any step). A report that was not saved comes back in its field, or, where the
// step can no longer be marked, to copy (`kept`, lib/kept.ts). A task's page has its
// discussion for whoever opens its project's channel (data/messages.ts, `getDiscussion`),
// which `discussion` opens, `replies` shows from where "Show earlier replies" led, and `edit`
// has a message of open to edit; `now` is the moment the page was asked for, before anything was
// read, from which its signal asks what changed; `back`: the conversation a task's page was
// opened from, which its way back leads to.
export async function StepView({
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
  const task = project.kind === 'collab' ? project.tasks[index] : null
  if (task) {
    const talk = project.template ? null : await getDiscussion(person, task.id, replies)
    const page = `${stepPath(project, index + 1)}?discussion`
    return (
      <TaskView
        person={person}
        project={project}
        task={task}
        kept={kept}
        back={back}
        taken={taken}
        discussion={
          talk && {
            talk,
            now,
            zone: await zoneOf(person),
            here: replies ? repliesPath(page, replies) : page,
            earlier: (id: string) => repliesPath(page, id),
            open: discussion,
            edit,
          }
        }
      />
    )
  }
  const step = project.steps[index]
  if (!step) notFound()

  const isMember = project.membership === 'member'
  const isDone = isMember && step.done
  const isWorkshop = step.isEvent && step.recordingUrl !== null
  const rsvp = step.isEvent && !isWorkshop
  const connects = step.connectsDiscord && discordOn()
  const canMark = isMember && !project.ended && !step.done && !step.past && !connects
  const asksReport = step.reportQuestion !== ''
  const { next } = progressOf(project.steps)
  const recording = webLink(step.recordingUrl)
  const here = stepPath(project, Number(number))
  const stepId = <input type="hidden" name="step" value={step.id} />
  const act = !isDone && !step.past && (
    <StepAction step={step} back={here} connected={person.discordUserId !== null} />
  )

  const actions = (
    <div className="mt-8 border-t border-line pt-6" data-testid="step-actions">
      {isDone ? (
        <DoneLine
          label={rsvp ? 'RSVPed' : 'Done'}
          undo={
            !project.ended &&
            !(step.connectsDiscord && person.discordUserId !== null) && (
              <form action={undoDone}>
                {stepId}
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
                href={stepPath(project, project.steps.indexOf(next) + 1)}
                className={button.primary}
                data-testid="next-step"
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
            <MarkDone form={!asksReport && stepId} main={!act}>
              <Icon name="check" />{' '}
              {asksReport ? 'Send report' : rsvp ? 'I’ve RSVPed' : 'Mark done'}
            </MarkDone>
          )}
        </div>
      )}
    </div>
  )
  const shows = isDone || canMark || Boolean(act) || recording !== null

  return (
    <HubFrame person={person} tab={tabOf(project)}>
      <Crumb
        href={groupPath(project)}
        aside={
          project.canManage && (
            <Link href={stepFormPath(project, step.id)} className={button.tool} data-testid="edit">
              Edit
            </Link>
          )
        }
      >
        {project.name}
      </Crumb>
      <PageHead title={step.title}>
        <MetaList>
          <MetaItem>
            Step {number} of {project.steps.length}
            {step.optional && ' · Optional'}
          </MetaItem>
          {step.isEvent && (
            <MetaItem icon="calendar">
              {isWorkshop ? 'Workshop' : step.past ? 'Past event' : 'Event'}
              {step.day && step.upcoming && ` · ${eventDayLabel(step.day)}`}
            </MetaItem>
          )}
          {step.minutes !== null && <MetaItem icon="clock">{minutesLabel(step.minutes)}</MetaItem>}
        </MetaList>
        {step.connectsDiscord && <DiscordNotice status={discord} />}
      </PageHead>
      {step.body && (
        <div data-testid="how-to">
          <Markdown>{step.body}</Markdown>
        </div>
      )}
      {isDone && step.report && (
        <div className="mt-9 border-l-4 border-blue pl-4" data-testid="own-report">
          <p className="text-[17px] font-bold">{step.reportQuestion}</p>
          <p className="mt-1.5 whitespace-pre-wrap">{step.report}</p>
        </div>
      )}
      {connects && !isDone && isMember && <DiscordConsent />}
      {asksReport && canMark ? (
        <form action={markDone}>
          {stepId}
          <div className="mt-9 flex flex-col gap-5">
            <Refused kept={kept} />
            <SizeCheck />
            <div className="border-l-4 border-blue pl-4">
              <TextArea
                name="report"
                label={step.reportQuestion}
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
              <KeptTexts kept={kept} fields={{ report: step.reportQuestion }} />
            </div>
          )}
          {shows && actions}
        </>
      )}
    </HubFrame>
  )
}

/**
 * Mark done: a form of its own with the step's id (`form`), or, on a step that asks for a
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
 * The button of a step (Spec 14.2): of a step of Get started, Discord's own, which is what does
 * the step (rule 37), a page of the hub, or a link out of it; of an event its RSVP, while its
 * day has not passed. Null where it has none: any other step's links stand in its how-to.
 */
function StepAction({
  step,
  back,
  connected,
}: {
  step: ProjectStep
  back: string
  connected: boolean
}) {
  if (step.connectsDiscord) {
    return discordOn() && !connected ? <ConnectDiscord back={back} /> : null
  }
  const label = step.actionLabel
  if (step.actionUrl && isHubPage(step.actionUrl)) {
    return (
      <Link href={step.actionUrl} className={button.primary} data-testid="step-action">
        {label || 'Open'} <Icon name="right" />
      </Link>
    )
  }
  const link = webLink(step.actionUrl)
  // An event's day has passed: nothing to RSVP to. A workshop keeps its recording.
  if (!link || (step.isEvent && step.day !== null && !step.upcoming)) return null
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className={button.primary}
      data-testid="step-action"
    >
      {label || (step.isEvent ? 'RSVP' : `Open ${link.host}`)} <Icon name="external" />
    </a>
  )
}
