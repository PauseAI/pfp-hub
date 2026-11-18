import Link from 'next/link'
import { TextArea } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Markdown } from '@/components/markdown'
import { Act, DocList, Out } from '@/components/mock'
import { Block, button, Crumb, PageHead, quietAction } from '@/components/ui'
import { eventDayLabel, minutesLabel } from '@/lib/format'
import { at, projectPage, stepPage } from '@/lib/links'
import { stateThatShows, type ProjectView, type Step, type View } from '@/world'

/**
 * A step's page (Spec 15.1): the how-to, its resources, the link to act on where it has one,
 * and for a member Mark done; a step marked done offers the next one. The address is the step's
 * number among its quest's steps, from 1. A workshop says so above its title, with its day, and
 * has the recording beside RSVP. A step to report back asks its question, and sending the
 * answer is what marks it done.
 */
export function StepPage({
  view,
  project,
  index,
}: {
  view: View
  project: ProjectView
  index: number
}) {
  const step = project.steps[index]
  const isDone = project.done.includes(index)
  const canMark = project.joined && !isDone
  const next = project.next === null ? null : project.steps[project.next]
  // Marking it done leads to the state in which the volunteer has done it, where one is.
  const doneIn = stateThatShows(view, (later) =>
    later.projects.some(({ slug, done }) => slug === project.slug && done.includes(index)),
  )
  const whenDone = doneIn ? at(doneIn, stepPage(project.slug, index + 1)) : undefined

  return (
    <HubFrame view={view} tab="projects">
      <Crumb href={at(view.state, projectPage(project.slug))}>{project.name}</Crumb>
      <PageHead
        eyebrow={
          <>
            Step {index + 1} of {project.steps.length}
            {step.workshop && (
              <>
                {' · '}
                <Icon name="calendar" className="align-[-0.15em]" /> Workshop ·{' '}
                {eventDayLabel(step.workshop)}
              </>
            )}
            {' · '}
            <Icon name="clock" className="align-[-0.15em]" /> {minutesLabel(step.minutes)}
          </>
        }
        title={step.title}
      />
      <Markdown state={view.state}>{step.body}</Markdown>
      {step.docs && (
        <Block title="Resources" testId="resources">
          <DocList docs={step.docs} />
        </Block>
      )}
      {step.report && canMark && (
        <div className="mt-9 border-l-4 border-blue pl-4">
          <TextArea name="report" label={step.report} rows={4} testId="report" />
        </div>
      )}

      {(isDone || canMark || step.action) && (
        <div
          className="mt-8 flex flex-wrap items-center gap-3 border-t-2 border-ink pt-6"
          data-testid="step-actions"
        >
          {isDone ? (
            <>
              <p
                className="flex min-h-11 items-center gap-2 bg-blue px-[18px] font-bold text-white"
                data-testid="done"
              >
                <Icon name="check" /> Done
              </p>
              {next && (
                <Link
                  href={at(view.state, stepPage(project.slug, project.next! + 1))}
                  className={button.primary}
                  data-testid="next-step"
                >
                  Next: {next.title} <Icon name="right" />
                </Link>
              )}
              <Act className={`${quietAction} min-h-11 px-1.5`} testId="undo">
                Undo
              </Act>
            </>
          ) : (
            <>
              {step.action && (
                <StepAction
                  view={view}
                  action={step.action}
                  done={canMark ? whenDone : undefined}
                />
              )}
              {step.workshop && (
                <Out className={button.secondary} solid testId="recording">
                  Watch the recording
                </Out>
              )}
              {canMark && (
                <Act
                  to={whenDone}
                  className={step.action ? button.secondary : button.primary}
                  testId="mark-done"
                >
                  <Icon name="check" /> {step.report ? 'Send report' : 'Mark done'}
                </Act>
              )}
            </>
          )}
        </div>
      )}
    </HubFrame>
  )
}

/**
 * The link a step acts on: a page of the hub, Discord's own button, or a link out of the hub.
 * Connecting Discord is what does that step: its button leads where Mark done leads (`done`).
 */
function StepAction({
  view,
  action,
  done,
}: {
  view: View
  action: NonNullable<Step['action']>
  done?: string
}) {
  if (action.to) {
    return (
      <Link href={at(view.state, action.to)} className={button.primary} data-testid="step-action">
        {action.label} <Icon name="right" />
      </Link>
    )
  }
  if (action.discord) {
    return (
      <Act to={done} className={button.discord} testId="step-action">
        {action.label}
      </Act>
    )
  }
  return (
    <Out className={button.primary} solid testId="step-action">
      {action.label}
    </Out>
  )
}
