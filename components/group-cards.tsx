import type { GroupKind } from '@/generated/prisma/client'
import { eventDayLabel } from '@/lib/format'
import { Icon } from './icon'

// What the cards and pages of projects share with Manage: what a thing is called, and an
// event's marks. A project's card is components/project-card.tsx, a team's team-card.tsx.

/** What a thing is, in a word (P 15, 17): on its card and above its page's title. */
export const KIND: Record<GroupKind, string> = {
  quest: 'Quest',
  collab: 'Collab',
  local_community: 'Local community',
  local_group: 'Local group',
  national_team: 'National team',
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
