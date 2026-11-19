import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Markdown } from '@/components/markdown'
import { button, Crumb, PageHead, quietAction } from '@/components/ui'
import { getGroup } from '@/data/groups'
import { eventDayLabel, minutesLabel, webLink } from '@/lib/format'
import { hasSteps } from '@/lib/kinds'
import { groupPath, stepFormPath, stepPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { markDone, undoDone } from '../actions'

// A step's page (Spec 11): the how-to with its links, the step's action button where it has
// one, and for a member Mark done; a step marked done offers the next one. The address is the
// step's number among its stream's steps, from 1. Whoever manages the stream gets Edit, the
// step's form in Manage. An event (Spec 11) says so above its title, with its day; its button is
// RSVP, and marking it done says that one has RSVPed. Once its day has passed it says "Past
// event", and offers neither RSVP nor Mark done; whoever had RSVPed keeps it.
export default async function StepPage({ params }: PageProps<'/s/[slug]/[step]'>) {
  const person = await requireInHub()
  const { slug, step: number } = await params
  const group = await getGroup(person, slug)
  const step =
    group && hasSteps(group.kind) && /^[1-9]\d{0,3}$/.test(number)
      ? group.steps[Number(number) - 1]
      : null
  if (!group || !step) notFound()

  const isMember = group.membership === 'member'
  const isDone = isMember && step.done
  const action = webLink(step.actionUrl)
  const next = group.steps.find((other) => !other.done && !other.past)
  const stepId = <input type="hidden" name="step" value={step.id} />

  return (
    <HubFrame person={person} tab="projects">
      <Crumb
        href={groupPath(group)}
        aside={
          group.canManage && (
            <Link href={stepFormPath(group, step.id)} className={button.tool} data-testid="edit">
              Edit
            </Link>
          )
        }
      >
        {group.name}
      </Crumb>
      <PageHead
        eyebrow={
          <>
            Step {number} of {group.steps.length}
            {step.isEvent && (
              <>
                {' · '}
                <Icon name="calendar" className="align-[-0.15em]" />{' '}
                {step.past ? 'Past event' : 'Event'}
                {step.day && !step.past && ` · ${eventDayLabel(step.day)}`}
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
      />
      {step.body && <Markdown>{step.body}</Markdown>}

      {(action || isMember) && (isDone || !step.past) && (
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
                <Icon name="check" /> {step.isEvent ? 'RSVPed' : 'Done'}
              </p>
              {next && (
                <Link
                  href={stepPath(group, group.steps.indexOf(next) + 1)}
                  className={button.primary}
                  data-testid="next-step"
                >
                  Next: {next.title} <Icon name="right" />
                </Link>
              )}
              <form action={undoDone}>
                {stepId}
                <button className={`${quietAction} min-h-11 px-1.5`} data-testid="undo">
                  Undo
                </button>
              </form>
            </>
          ) : (
            <>
              {action && (
                <a
                  href={action.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={button.primary}
                  data-testid="step-action"
                >
                  {step.isEvent ? 'RSVP' : `Open ${action.host}`} <Icon name="external" />
                </a>
              )}
              {isMember && (
                <form action={markDone}>
                  {stepId}
                  <button
                    className={action ? button.secondary : button.primary}
                    data-testid="mark-done"
                  >
                    <Icon name="check" /> {step.isEvent ? 'I’ve RSVPed' : 'Mark done'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </HubFrame>
  )
}
