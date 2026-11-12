import type { Round } from './days'

// How the pages word names, times, distances and links.

/** The first word of a name: how the hub greets. */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

// Letters, with hyphens or apostrophes between them: "Mary-Jane", "O'Brien", "D’Angelo".
const NAME_WORD = /^\p{L}\p{M}*(?:[-'’]?\p{L}\p{M}*)*$/u

/**
 * The name an email may greet with (Spec 5): the first word of the name, if it looks like a
 * first name (only letters, hyphens and apostrophes, at most 20 characters), else null. The
 * name came from the public form (CLAUDE.md, rule 8), so nothing else of it goes into a mail.
 */
export function greetingNameOf(name: string): string | null {
  const first = firstNameOf(name)
  if (Array.from(first).length > 20 || !NAME_WORD.test(first)) return null
  return first.charAt(0).toUpperCase() + first.slice(1)
}

/** Up to two letters for a person's square: of their first and last name, else of their address. */
export function initialsOf(name: string, email = ''): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words
  const initials = letters.map((word) => Array.from(word)[0]).join('')
  return (initials || Array.from(email)[0] || '?').toUpperCase()
}

/** The time a step takes: "20 min", "1 hour", "1.5 hours". */
export function minutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 30) / 2
  return hours === 1 ? '1 hour' : `${hours} hours`
}

/** The day something happened, as the hub's reviewers read it: "Nov 11", in Eastern time. */
export function dayOf(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'America/New_York',
  })
}

/**
 * A day (YYYY-MM-DD) as the pages name it: "Nov 12". A stream's round lasts weeks, so its days
 * need no year: "Dec 3 – Jan 14" is this winter.
 */
export function dayLabel(day: string): string {
  return new Date(day).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

/** The day of an event, with its weekday: "Thu, Dec 3". */
export function eventDayLabel(day: string): string {
  return new Date(day).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

/** When a stream runs: "Nov 12 – Dec 10", "From Nov 12", "Until Dec 10"; null without days. */
export function roundLabel({ firstDay, lastDay }: Round): string | null {
  const [first, last] = [firstDay, lastDay].map((day) => day && dayLabel(day))
  if (first && last) return `${first} – ${last}`
  if (first) return `From ${first}`
  return last ? `Until ${last}` : null
}

/** A distance in whole miles, never under one: "34 mi from you". */
export function milesLabel(miles: number): string {
  return `${Math.max(1, Math.round(miles)).toLocaleString('en-US')} mi from you`
}

/**
 * A link somebody typed, if a page may link it: an http or https address. Everything else
 * (`javascript:`, a path, a typo) is null. `host` and `text` are how the pages name it:
 * "lu.ma" and "lu.ma/pfp-detroit".
 */
export function webLink(
  value: string | null | undefined,
): { href: string; host: string; text: string } | null {
  if (!value || !URL.canParse(value)) return null
  const url = new URL(value)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const host = url.host.replace(/^www\./, '')
  return { href: url.href, host, text: host + url.pathname.replace(/\/$/, '') }
}
