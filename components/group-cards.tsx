import type { GroupSummary, OwnGroup } from '@/data/groups'
import type { GroupKind } from '@/generated/prisma/client'
import { closesOn, type Phase, type Round } from '@/lib/days'
import { dayLabel, eventDayLabel, milesLabel, roundLabel } from '@/lib/format'
import { groupPath } from '@/lib/links'
import { milesBetween } from '@/lib/zip'
import { Icon } from './icon'
import { Card, CardMeta, HiddenBadge, StatusBadge, WaitingCount } from './ui'

// The cards of the main page and of the lists (Spec 7–10, 16). A card says what a thing is
// and where you stand in it; what you can do about it is on its page.

/**
 * What a thing is, in a word: on your cards and above its page's title. A stream without
 * application is a stream to whoever reads its page: that nobody applies to it shows in its tag
 * and its Join. Getting started is nowhere called a stream: it is where everyone starts.
 */
export const KIND: Record<GroupKind, string> = {
  stream: 'Stream',
  open_stream: 'Stream',
  local_group: 'Local group',
  getting_started: 'Start here',
  vacancy: 'Vacancy',
}

/**
 * What marks a step that is an event (Spec 11): a calendar before its title, in red like what
 * leads somewhere, done or not.
 */
export function EventMark() {
  return <Icon name="calendar" className="mr-1.5 text-red" />
}

/**
 * A stream's next event (the revamp's Spec 5), on its card and in its page's head: when one can
 * start. Getting started's too. Nothing once every event day has passed.
 */
export function NextEvent({ group }: { group: { nextEvent: string | null } }) {
  if (!group.nextEvent) return null
  return (
    <p className="text-[15px]" data-testid="next-event">
      <EventMark />
      Next event: <strong>{eventDayLabel(group.nextEvent)}</strong>
    </p>
  )
}

/**
 * Until when a stream takes applications, beside when it runs (the revamp's Spec 3): "Apply by
 * Nov 12" while it is open ("Join by" where nobody applies); once it is closed, or has ended,
 * that it is, on its card and where its page had Apply. Null for one that is open for good.
 */
export function applyLine(group: Round & { kind: GroupKind; phase: Phase }): string | null {
  const joined = group.kind === 'open_stream'
  if (group.phase === 'past') return 'Ended'
  if (group.phase === 'closed') return joined ? 'Closed to new members' : 'Applications closed'
  const closes = closesOn(group)
  return closes && `${joined ? 'Join' : 'Apply'} by ${dayLabel(closes)}`
}

/**
 * The order of streams to join, and of all streams (the revamp's Spec 2 and 4): the open ones
 * first, the nearest day to apply by first, then those open for good, those without application
 * last; the closed ones after them. Ties keep their order: by name, as the lists come.
 */
export function streamOrder(a: GroupSummary, b: GroupSummary): number {
  const rank = (group: GroupSummary) => [
    group.phase === 'open' ? 0 : 1,
    closesOn(group) ?? '9999-12-31',
    group.kind === 'open_stream' ? 1 : 0,
  ]
  const [x, y] = [rank(a), rank(b)]
  const differs = x.findIndex((value, index) => value !== y[index])
  return differs < 0 ? 0 : x[differs] < y[differs] ? -1 : 1
}

/** Miles from where the person lives to a local group; null if either has no ZIP code. */
export function milesTo(person: { zip: string | null }, group: { zip: string | null }) {
  return person.zip && group.zip ? milesBetween(person.zip, group.zip) : null
}

/**
 * Something you are in, wait on or lead (Spec 8): a stream shows when it runs, its next event
 * and your next step (an event that has passed is nobody's), a local group its next meeting, an
 * application that waits its badge, one you lead how many applications wait.
 */
export function OwnCard({ group }: { group: OwnGroup }) {
  const next = group.steps.find((step) => !step.done && !step.past)
  const done = group.steps.filter((step) => step.done).length
  return (
    <Card
      href={groupPath(group)}
      title={group.name}
      kind={KIND[group.kind]}
      badge={
        group.membership === 'pending' ? (
          <StatusBadge status="pending" />
        ) : (
          (group.hidden || !!group.waiting) && (
            <span className="flex gap-2">
              <HiddenBadge hidden={group.hidden} />
              <WaitingCount count={group.waiting} label />
            </span>
          )
        )
      }
      testId={`card-${group.slug}`}
    >
      <NextEvent group={group} />
      <CardMeta icon="calendar" parts={[roundLabel(group)]} />
      {group.membership === 'member' && group.kind === 'local_group' && group.meetingLine && (
        <p>
          <Icon name="calendar" className="mr-0.5 text-blue" /> Next meeting: {group.meetingLine}
        </p>
      )}
      {group.membership === 'member' && group.kind !== 'local_group' && group.steps.length > 0 && (
        <>
          {next ? (
            <p>
              <strong>Up next:</strong> {next.isEvent && <EventMark />}
              {next.title}
            </p>
          ) : (
            // What is left may be events that have passed: those are not done.
            done === group.steps.length && (
              <p>
                <Icon name="check" className="mr-0.5 text-blue" /> All steps done
              </p>
            )
          )}
          <p className="text-sm text-muted">
            {done} of {group.steps.length} steps done
          </p>
        </>
      )}
    </Card>
  )
}

/** A local group to join: how far, where, how often it meets. `standing` adds your badge. */
export function LocalGroupCard({
  group,
  miles,
  standing = false,
}: {
  group: GroupSummary
  miles: number | null
  standing?: boolean
}) {
  return (
    <Card
      href={groupPath(group)}
      title={group.name}
      badge={standing ? <StatusBadge status={group.membership} /> : undefined}
      testId={`card-${group.slug}`}
    >
      <CardMeta icon="pin" parts={[miles === null ? null : milesLabel(miles), group.place]} />
      <CardMeta icon="calendar" parts={[group.commitment]} />
    </Card>
  )
}

/**
 * A stream, with or without application (Spec 10), with its next event, when it runs and until
 * when one applies. `standing` adds your badge: Joined, Pending.
 */
export function StreamCard({
  group,
  standing = false,
}: {
  group: GroupSummary
  standing?: boolean
}) {
  const status = standing ? group.membership : null
  return (
    <Card
      href={groupPath(group)}
      title={group.name}
      badge={
        (group.hidden || status === 'member' || status === 'pending') && (
          <span className="flex gap-2">
            <StatusBadge status={status} />
            <HiddenBadge hidden={group.hidden} />
          </span>
        )
      }
      testId={`card-${group.slug}`}
    >
      <NextEvent group={group} />
      <CardMeta icon="calendar" parts={[roundLabel(group), applyLine(group)]} />
      <CardMeta icon="clock" parts={[group.commitment]} />
      <CardMeta icon="pin" parts={[group.place]} />
      <CardMeta icon="user" parts={[group.lead && `Led by ${group.lead.name}`]} />
      {group.kind === 'open_stream' && (
        <p className="mt-auto pt-2">
          <span
            className="inline-block border-2 border-blue px-[9px] py-0.5 text-[13px] font-extrabold tracking-[0.02em] text-blue"
            data-testid="no-application"
          >
            No application required
          </span>
        </p>
      )}
    </Card>
  )
}

/** A vacancy (Spec 16); an application that waits shows as Sent. */
export function VacancyCard({ group }: { group: GroupSummary }) {
  return (
    <Card
      href={groupPath(group)}
      title={group.name}
      badge={
        group.membership === 'pending' || group.membership === 'member' ? (
          <StatusBadge status={group.membership} vacancy />
        ) : (
          group.hidden && <HiddenBadge hidden />
        )
      }
      testId={`card-${group.slug}`}
    >
      <CardMeta icon="clock" parts={[group.commitment]} />
      <CardMeta icon="pin" parts={[group.place]} />
    </Card>
  )
}
