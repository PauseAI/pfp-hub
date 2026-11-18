import type { GroupSummary, OwnGroup } from '@/data/groups'
import type { Enrolls, GroupKind } from '@/generated/prisma/client'
import { eventDayLabel, milesLabel } from '@/lib/format'
import { hasSteps } from '@/lib/kinds'
import { groupPath } from '@/lib/links'
import { milesBetween } from '@/lib/zip'
import { Icon } from './icon'
import { Card, CardMeta, HiddenBadge, StatusBadge, WaitingCount } from './ui'

// The cards of the main page and of the lists, as before v2, on v2's kinds: a card says what
// a thing is and where you stand in it; what you can do about it is on its page.

/** What a thing is, in a word (P 15, 17): on your cards and above its page's title. */
export const KIND: Record<GroupKind, string> = {
  quest: 'Quest',
  collab: 'Collab',
  local_community: 'Local community',
  local_group: 'Local group',
  national_team: 'National team',
  vacancy: 'Vacancy',
}

/** The same of one group: Get started is where everyone starts. */
export function kindOf(group: { kind: GroupKind; enrolls: Enrolls | null }): string {
  return group.enrolls === 'everyone' ? 'Start here' : KIND[group.kind]
}

/**
 * What marks a step that is an event (Spec 11): a calendar before its title, in red like what
 * leads somewhere, done or not.
 */
export function EventMark() {
  return <Icon name="calendar" className="mr-1.5 text-red" />
}

/**
 * A quest's next event, on its card and in its page's head: when one can start. Nothing once
 * every event day has passed.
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

/** That a project has ended, on its card and where its page had Apply or Join; else null. */
export function endedLine(group: { ended: GroupSummary['ended'] }): string | null {
  return group.ended && 'Ended'
}

/** Miles from where the person lives to a local team; null if either has no ZIP code. */
export function milesTo(person: { zip: string | null }, group: { zip: string | null }) {
  return person.zip && group.zip ? milesBetween(person.zip, group.zip) : null
}

/**
 * Something you are in, wait on or lead: a quest shows its next event and your next step (an
 * event that has passed is nobody's), an application that waits its badge, one you lead how
 * many applications wait.
 */
export function OwnCard({ group }: { group: OwnGroup }) {
  const next = group.steps.find((step) => !step.done && !step.past)
  const done = group.steps.filter((step) => step.done).length
  return (
    <Card
      href={groupPath(group)}
      title={group.name}
      kind={kindOf(group)}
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
      {group.membership === 'member' && hasSteps(group.kind) && group.steps.length > 0 && (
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

/** A team to join: how far, where, how often it meets. `standing` adds your badge. */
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
 * A project, joined by application or by anybody, with its next event, and that it has ended
 * once it has. `standing` adds your badge: Joined, Pending.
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
      <CardMeta icon="calendar" parts={[endedLine(group)]} />
      <CardMeta icon="clock" parts={[group.commitment]} />
      <CardMeta icon="pin" parts={[group.place]} />
      <CardMeta icon="user" parts={[group.lead && `Led by ${group.lead.name}`]} />
      {!group.byApplication && group.enrolls === null && (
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

/** A vacancy; an application that waits shows as Sent. */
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
