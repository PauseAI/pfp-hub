import type { GroupSummary, OwnGroup } from '@/data/groups'
import type { GroupKind } from '@/generated/prisma/client'
import { milesLabel } from '@/lib/format'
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

/** Miles from where the person lives to a local group; null if either has no ZIP code. */
export function milesTo(person: { zip: string | null }, group: { zip: string | null }) {
  return person.zip && group.zip ? milesBetween(person.zip, group.zip) : null
}

/**
 * Something you are in, wait on or lead (Spec 8): a stream shows your next step, a local group
 * its next meeting, an application that waits its badge, one you lead how many applications
 * wait.
 */
export function OwnCard({ group }: { group: OwnGroup }) {
  const next = group.steps.find((step) => !step.done)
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
            <p>
              <Icon name="check" className="mr-0.5 text-blue" /> All steps done
            </p>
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

/** A stream to join, with or without application (Spec 10). */
export function StreamCard({ group }: { group: GroupSummary }) {
  return (
    <Card
      href={groupPath(group)}
      title={group.name}
      badge={group.hidden ? <HiddenBadge hidden /> : undefined}
      testId={`card-${group.slug}`}
    >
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
