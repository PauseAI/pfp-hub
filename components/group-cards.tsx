import type { GroupKind } from '@/generated/prisma/client'
import { eventDayLabel } from '@/lib/format'
import { LOCAL_STATUS, TEAM_KINDS } from '@/lib/kinds'
import { Icon } from './icon'

// What the cards and pages of projects share with Manage: what a thing is called, and an
// event's marks. A project's card is components/project-card.tsx, a team's team-card.tsx.

/**
 * What a thing is, in a word (P 15, 17): on its card and above its page's title. A team's is
 * `TEAM_KINDS`: both kinds of local team are a local group, beside which its status shows.
 */
export const KIND: Record<GroupKind, string> = {
  quest: 'Quest',
  collab: 'Collab',
  ...TEAM_KINDS,
  vacancy: 'Vacancy',
}

/**
 * What a thing is, in a line of text: a local group with its status (Spec 12), "Forming local
 * group" or "Established local group"; anything else as `KIND` says.
 */
export function kindLine(kind: GroupKind): string {
  return kind === 'local_community' || kind === 'local_group'
    ? `${LOCAL_STATUS[kind]} local group`
    : KIND[kind]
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
