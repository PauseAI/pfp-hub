import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { dateOfDay, dayOfDate, hubToday } from '@/lib/days'
import { PROJECTS, TEAMS } from '@/lib/kinds'
import type { EventContent } from '@/lib/manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { editedBy, inHub } from './rules'

// The events of a project or a team (since 2026-12-10, the vault's item "consider revamping
// projects so it's not project level quest vs collab but task level", Spec 10; rule 71 of
// data/rules.ts), in place of a task for everyone that was an event: what its page lists and
// its card's next event (data/projects.ts, data/teams.ts read them with these), and what
// Manage adds, changes and removes of them.

/** An event as a page and Manage show it: its day as a day (lib/days.ts). */
export type GroupEvent = {
  id: string
  title: string
  day: string | null
  time: string
  link: string | null
}

/**
 * Rule 71: the events a page lists, of the hub's `today`: those whose day is today or ahead,
 * the nearest first, then those without a day, the oldest first. One whose day has passed
 * shows nowhere, and stays stored.
 */
export const shownEvents = (today = hubToday()) =>
  ({
    where: { OR: [{ day: null }, { day: { gte: dateOfDay(today)! } }] },
    orderBy: [{ day: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
    select: { id: true, title: true, day: true, time: true, link: true },
  }) satisfies Prisma.Group$eventsArgs

/** Rule 71: of a card, the day of its group's next event, today's or ahead (`nextEventOf`). */
export const nextEvent = (today = hubToday()) =>
  ({
    where: { day: { gte: dateOfDay(today)! } },
    orderBy: { day: 'asc' },
    take: 1,
    select: { day: true },
  }) satisfies Prisma.Group$eventsArgs

/** An event's row as a page shows it. */
export const eventOf = <Row extends { day: Date | null }>({ day, ...event }: Row) => ({
  ...event,
  day: dayOfDate(day),
})

/** The day of the next event, of what `nextEvent` read; null for none. */
export const nextEventOf = (events: { day: Date | null }[]): string | null =>
  dayOfDate(events[0]?.day ?? null)

/**
 * Rule 71: a group whose events the person changes: a project or a team whose texts they edit
 * (rules 10 and 39: whoever manages it, a local circle's members), but a template, whose copies
 * get no event, and a project that has ended.
 */
const eventsEditedBy = (person: Person) =>
  ({
    kind: { in: [...PROJECTS, ...TEAMS] },
    template: false,
    ended: null,
    AND: [editedBy(person)],
  }) satisfies Prisma.GroupWhereInput

/** Where a group's events stand: its page and its Manage, by its kind and address. */
export type EventPlace = { kind: GroupKind; slug: string }

const PLACE = { kind: true, slug: true } satisfies Prisma.GroupSelect

/**
 * Rule 71: adds an event to a group whose events the person changes. The same title on the same
 * day as one added there within the last minute is the same Save sent twice, and adds nothing.
 * Null, changing nothing, for anybody else.
 */
export async function addEvent(
  person: Person,
  groupId: string,
  event: EventContent,
): Promise<EventPlace | null> {
  if (!inHub(person)) return null
  const group = await prisma.group.findFirst({
    where: { id: groupId, ...eventsEditedBy(person) },
    select: {
      ...PLACE,
      events: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
    },
  })
  if (!group) return null
  const last = group.events.at(0)
  const again =
    last?.title === event.title &&
    dayOfDate(last.day) === event.day &&
    last.createdAt.getTime() > Date.now() - 60_000
  if (!again) {
    await prisma.event.create({ data: { groupId, ...event, day: dateOfDay(event.day) } })
  }
  return { kind: group.kind, slug: group.slug }
}

/** Rule 71: changes an event of a group whose events the person changes; null otherwise. */
export async function updateEvent(
  person: Person,
  eventId: string,
  event: Partial<EventContent>,
): Promise<EventPlace | null> {
  if (!inHub(person)) return null
  const where = { id: eventId, group: eventsEditedBy(person) } satisfies Prisma.EventWhereInput
  const found = await prisma.event.findFirst({ where, select: { group: { select: PLACE } } })
  if (!found) return null
  const { count } = await prisma.event.updateMany({ where, data: rowOf(event) })
  return count > 0 ? found.group : null
}

/** Rule 71: removes an event of a group whose events the person changes; null otherwise. */
export async function removeEvent(person: Person, eventId: string): Promise<EventPlace | null> {
  if (!inHub(person)) return null
  const where = { id: eventId, group: eventsEditedBy(person) } satisfies Prisma.EventWhereInput
  const found = await prisma.event.findFirst({ where, select: { group: { select: PLACE } } })
  if (!found) return null
  const { count } = await prisma.event.deleteMany({ where })
  return count > 0 ? found.group : null
}

/** An event's columns, of the fields that changed: its day as its column takes it. */
function rowOf({ day, ...event }: Partial<EventContent>) {
  return { ...event, ...(day !== undefined && { day: dateOfDay(day) }) }
}
