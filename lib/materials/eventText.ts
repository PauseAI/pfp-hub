// Ported from PauseAI's materials maker (CC BY 4.0; README, Materials), in American English.

/** PFP's events, on Luma (luma.com/pfp, the website's "Events"): the readable link printed on event designs. */
export const EVENTS_PAGE_URL = 'luma.com/pfp'

/** "Saturday, December 5", with the year added when it is not this year. */
export function formatDay(date: Date, timeZone: string, now = new Date()): string {
  const parts = (d: Date) =>
    Object.fromEntries(
      new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone,
      })
        .formatToParts(d)
        .map((p) => [p.type, p.value]),
    )
  const p = parts(date)
  const thisYear = parts(now).year
  return `${p.weekday}, ${p.month} ${p.day}${p.year !== thisYear ? `, ${p.year}` : ''}`
}

/** "7pm" or "6:30pm". */
export function formatClock(hours: number, minutes: number): string {
  const suffix = hours >= 12 ? 'pm' : 'am'
  const h = hours % 12 || 12
  return minutes ? `${h}:${String(minutes).padStart(2, '0')}${suffix}` : `${h}${suffix}`
}

/** "6:30pm – 8pm" from time input values, or just the start. Empty without a start. */
export function formatPickedTimeRange(start: string, end: string): string {
  const from = formatPickedTime(start)
  const to = formatPickedTime(end)
  return from && to ? `${from} – ${to}` : from
}

/** A date for the Event layout's example: the Saturday at least two weeks from `now`, as a date input holds it. */
export function exampleEventDate(now = new Date()): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 14, 12))
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7))
  return d.toISOString().slice(0, 10)
}

/** "Saturday, December 5" from a date input's "YYYY-MM-DD". Empty when it cannot be read. */
export function formatPickedDate(ymd: string, now = new Date()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd)
  if (!m) return ''
  // Noon UTC keeps the calendar day the same wherever the formatter's zone is.
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12))
  return formatDay(date, 'UTC', now)
}

/** "6:30pm" from a time input's "HH:MM". Empty when it cannot be read. */
export function formatPickedTime(hm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hm)
  return m ? formatClock(Number(m[1]), Number(m[2])) : ''
}
