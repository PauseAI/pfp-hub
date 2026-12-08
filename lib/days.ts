// The hub's day, and the days of a quest's events (the project ",revamp streams on the hub",
// Spec 5). A day is YYYY-MM-DD; the database keeps it as a DATE, which Prisma reads as
// midnight UTC.

/**
 * The hub's day, YYYY-MM-DD, in Pacific time: a day is over for the hub once it is over
 * everywhere in the contiguous US. An announcement is current through its last day, an event is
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

// A person's own clock (the vault's project ",implement messaging in the hub", Spec 11, 15 and
// 17.2): the morning's email and the hub's line of a task past its day come at 8 in the morning
// of their time zone.

/** The hour of messaging's mornings (M 11, 17.2): 8 in the morning. */
export const MORNING = 8

/** How far `timeZone`'s clock is ahead of UTC at the moment `at`, in milliseconds. */
function aheadOf(at: Date, timeZone: string): number {
  const part = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  })
    .formatToParts(at)
    .reduce<Record<string, number>>((parts, { type, value }) => ({ ...parts, [type]: +value }), {})
  const local = Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second)
  return local - Math.floor(at.getTime() / 1000) * 1000
}

/** The moment when `timeZone`'s clock shows `hour` o'clock on `day` (YYYY-MM-DD). */
export function momentIn(day: string, hour: number, timeZone: string): Date {
  const wall = Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`)
  // Twice, for a day on which the clock is changed.
  const first = wall - aheadOf(new Date(wall), timeZone)
  return new Date(wall - aheadOf(new Date(first), timeZone))
}

/** The day before or after `day` (YYYY-MM-DD) by `days`. */
export function dayAfter(day: string, days = 1): string {
  return new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10)
}

/**
 * The day of the last morning (`MORNING`) that has passed by `timeZone`'s clock at `now`: today
 * from 8 on, before it yesterday.
 */
export function lastMorning(now: Date, timeZone: string): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(now)
  return now >= momentIn(today, MORNING, timeZone) ? today : dayAfter(today, -1)
}

/** The first Monday of the month of `day` (YYYY-MM-DD). */
function firstMondayOf(day: string): string {
  const first = `${day.slice(0, 7)}-01`
  return dayAfter(first, (8 - new Date(first).getUTCDay()) % 7)
}

/**
 * The day of the last Monday whose morning (`MORNING`) has passed by `timeZone`'s clock at
 * `now`: of any week, or (`monthly`) the first of a month. The email of the hub's new projects
 * that is due then is that Monday's (rule 69 of data/rules.ts).
 */
export function lastDigestDay(now: Date, timeZone: string, monthly: boolean): string {
  const morning = lastMorning(now, timeZone)
  const monday = dayAfter(morning, -((new Date(morning).getUTCDay() + 6) % 7))
  return monthly ? firstMondayOf(monday) : monday
}
