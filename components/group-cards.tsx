import type { GroupSummary } from '@/data/groups'
import type { Enrolls, GroupKind } from '@/generated/prisma/client'
import { eventDayLabel, milesLabel } from '@/lib/format'
import { groupPath } from '@/lib/links'
import { milesBetween } from '@/lib/zip'
import { Icon } from './icon'
import { Card, CardMeta, HiddenBadge, StatusBadge } from './ui'

// The cards of teams and of the vacancy, as before v2, on v2's kinds (a project's card is
// components/project-card.tsx), and what cards and pages share: a card says what a thing is
// and where you stand in it; what you can do about it is on its page.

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
