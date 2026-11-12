// The hub's day; a stream's days, which are optional (the project ",revamp streams on the hub",
// Spec 3): when a stream, with or without application, takes applications and when it has
// ended; and the days of its events (Spec 5). A day is YYYY-MM-DD; the database keeps it as a
// DATE, which Prisma reads as midnight UTC.

/**
 * The hub's day, YYYY-MM-DD, in Pacific time: a day is over for the hub once it is over
 * everywhere in the contiguous US. The announcement shows through its last day, a stream takes
 * applications through its apply-by day and runs through its last day.
 */
export function hubToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now)
}

/** A day of the calendar as a form sends it, YYYY-MM-DD: not Feb 30. */
export function isDay(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  )
}

/** A DATE of the database as a day, and back. */
export const dayOfDate = (date: Date | null): string | null =>
  date && date.toISOString().slice(0, 10)
export const dateOfDay = (day: string | null): Date | null => (day ? new Date(day) : null)

/** A stream's three days, each of them optional. */
export type Round = { firstDay: string | null; lastDay: string | null; applyBy: string | null }

/** A stream's three DATEs, as Prisma reads them. */
export type Dated = { firstDay: Date | null; lastDay: Date | null; applyBy: Date | null }

/** The round of a row of the database. */
export function roundOf({ firstDay, lastDay, applyBy }: Dated): Round {
  return { firstDay: dayOfDate(firstDay), lastDay: dayOfDate(lastDay), applyBy: dayOfDate(applyBy) }
}

/** The last day a stream takes applications: its apply-by day, else its first day; else none. */
export function closesOn(round: Round): string | null {
  return round.applyBy ?? round.firstDay
}

/**
 * Where a stream stands on a day. Open: it takes applications (a stream without application:
 * joins) through the day it closes on, as a stream without days always does. Closed: after
 * that day; the applications that wait can still be decided. Past: after its last day; closed,
 * and off the main page.
 */
export type Phase = 'open' | 'closed' | 'past'

export function phaseOf(round: Round, today = hubToday()): Phase {
  if (round.lastDay && round.lastDay < today) return 'past'
  const closes = closesOn(round)
  return closes && closes < today ? 'closed' : 'open'
}

/**
 * A step that is an event may carry its day (the revamp's Spec 5): ahead through the day
 * itself, passed after it.
 */
export type EventDay = { isEvent: boolean; day: string | null }

/** Whether a step is an event whose day has passed. */
export function hasPassed(step: EventDay, today = hubToday()): boolean {
  return step.isEvent && step.day !== null && step.day < today
}

/** A stream's next event: the nearest day of its event steps that has not passed; or none. */
export function nextEventOf(steps: EventDay[], today = hubToday()): string | null {
  const ahead = steps.flatMap((step) =>
    step.isEvent && step.day && step.day >= today ? [step.day] : [],
  )
  return ahead.sort()[0] ?? null
}
