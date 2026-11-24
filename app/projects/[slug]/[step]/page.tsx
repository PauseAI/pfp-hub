import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ConnectDiscord, DiscordConsent, DiscordNotice } from '@/components/discord'
import { TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Markdown } from '@/components/markdown'
import { TaskView } from '@/components/task-view'
import { button, Crumb, DoneLine, PageHead, quietAction } from '@/components/ui'
import { progressOf } from '@/data/groups'
import { getProject, type ProjectStep } from '@/data/projects'
import { APPLICATION_MAX } from '@/lib/applications'
import { discordOn } from '@/lib/discord'
import { eventDayLabel, minutesLabel, webLink } from '@/lib/format'
import { groupPath, isHubPage, stepFormPath, stepPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { markDone, undoDone } from '../../actions'

// A step's page (P 15.1; Spec 14.2), for whoever may open its quest: the how-to, where its
// links stand, a button where it has one (a step of Get started; an event's RSVP), and for a
// member Mark done; a step marked done says so on that line, with Undo, and offers the next
// one below. The address is the step's number among its quest's steps, from 1; of a collab
// the same address is a task's page (components/task-view.tsx). Whoever manages the quest
// gets Edit, the step's form in Manage.
// An event says so above its title, with its day; its button is RSVP, and marking it done says
// that one has RSVPed; once its day has passed it says "Past event" and offers neither. A
// workshop is an event with its recording beside RSVP, and is done after its day too. A step
// that asks for a report has its question with a field, and "Send report" marks it done. The
// step whose action is "Connect Discord" is done by connecting (where Discord is off, by Mark
// done, like any step).
export default async function StepPage({
  params,
  searchParams,
}: PageProps<'/projects/[slug]/[step]'>) {
  const person = await requireInHub()
  const { slug, step: number } = await params
  const project = await getProject(person, slug)
  const index = /^[1-9]\d{0,3}$/.test(number) ? Number(number) - 1 : -1
  const task = project?.kind === 'collab' ? project.tasks[index] : null
  if (project && task) return <TaskView person={person} project={project} task={task} />
  const step = project?.steps[index]
  if (!project || !step) notFound()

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
    <div className="mt-8 border-t-2 border-ink pt-6" data-testid="step-actions">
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
    <HubFrame person={person} tab="projects">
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
      <PageHead
        eyebrow={
          <>
            Step {number} of {project.steps.length}
            {step.optional && ' · Optional'}
            {step.isEvent && (
              <>
                {' · '}
                <Icon name="calendar" className="align-[-0.15em]" />{' '}
                {isWorkshop ? 'Workshop' : step.past ? 'Past event' : 'Event'}
                {step.day && step.upcoming && ` · ${eventDayLabel(step.day)}`}
              </>
            )}
            {step.minutes !== null && (
              <>
                {' · '}
                <Icon name="clock" className="align-[-0.15em]" /> {minutesLabel(step.minutes)}
              </>
            )}
          </>
        }
        title={step.title}
      >
        {step.connectsDiscord && <DiscordNotice status={(await searchParams).discord} />}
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
          <div className="mt-9 border-l-4 border-blue pl-4">
            <TextArea
              name="report"
              label={step.reportQuestion}
              defaultValue=""
              rows={4}
              required
              maxLength={APPLICATION_MAX}
              testId="report"
            />
          </div>
          {actions}
        </form>
      ) : (
        shows && actions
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
