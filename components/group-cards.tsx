import type { GroupKind } from '@/generated/prisma/client'
import { eventDayLabel } from '@/lib/format'
import { TEAM_KINDS } from '@/lib/kinds'
import { Icon } from './icon'

// What the cards and pages of projects share with Manage: what a thing is called, and an
// event's marks. A project's card is components/project-card.tsx, a team's team-card.tsx.

/**
 * What a thing is, in a word (P 15, 17): on its card, above its page's title and in a line of
 * text. A team's is `TEAM_KINDS`: a local circle or a local group (since 2026-12-01;
 * before, both a local group with its status beside it, "Forming" or "Established").
 */
export const KIND: Record<GroupKind, string> = {
  project: 'Project',
  ...TEAM_KINDS,
  vacancy: 'Vacancy',
}

/**
 * What marks an event (Spec 11): a calendar before its title or its day, in red like what leads
 * somewhere.
 */
export function EventMark() {
  return <Icon name="calendar" className="mr-1.5 text-red" />
}

/**
 * A project's or a team's next event, on its card (rule 71): the day of the nearest that has
 * one, today's or ahead. Nothing where none has.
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
