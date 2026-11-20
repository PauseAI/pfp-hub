// The hub's day, and the days of a quest's events (the project ",revamp streams on the hub",
// Spec 5). A day is YYYY-MM-DD; the database keeps it as a DATE, which Prisma reads as
// midnight UTC.

/**
 * The hub's day, YYYY-MM-DD, in Pacific time: a day is over for the hub once it is over
 * everywhere in the contiguous US. The announcement shows through its last day, an event is
 * ahead through its day.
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

/**
 * A step that is an event may carry its day: ahead through the day itself, passed after it.
 * A workshop is an event with its recording's link (Spec 14.2).
 */
export type EventDay = { isEvent: boolean; day: string | null; recordingUrl?: string | null }

/**
 * Whether a step is an event whose day has passed: it can be done no more. A workshop never
 * has: after its day it is done by watching its recording.
 */
export function hasPassed(step: EventDay, today = hubToday()): boolean {
  return step.isEvent && step.day !== null && step.day < today && !step.recordingUrl
}

/** A quest's next event: the nearest day of its event steps that has not passed; or none. */
export function nextEventOf(steps: EventDay[], today = hubToday()): string | null {
  const ahead = steps.flatMap((step) =>
    step.isEvent && step.day && step.day >= today ? [step.day] : [],
  )
  return ahead.sort()[0] ?? null
}
