// How the pages word names, times, distances and links.

/** The first word of a name: how the hub greets. */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

/** Up to two letters for a person's square: of their first and last name. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words
  const initials = letters.map((word) => Array.from(word)[0]).join('')
  return (initials || '?').toUpperCase()
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// Times are local and written as read ("2026-11-29T16:30", world/index.ts), so they are worded
// here by hand: the same on the server and in the browser.

/** "4:30 PM". */
export function clockLabel(at: string): string {
  const [hours, minutes] = at.slice(11, 16).split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`
}

/** A day (YYYY-MM-DD, or a time on it) as the pages name it: "Nov 12". */
export function dayLabel(day: string): string {
  return `${MONTHS[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8, 10))}`
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / 86_400_000)
}

/** A day with its weekday: "Sat, Dec 5". */
export function weekdayLabel(day: string): string {
  return `${WEEKDAYS[new Date(day.slice(0, 10)).getUTCDay()].slice(0, 3)}, ${dayLabel(day)}`
}

/** The line above a day's messages: "Today", "Yesterday", "Friday", "Nov 12". */
export function dayLine(at: string, now: string): string {
  const days = daysBetween(at, now)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return WEEKDAYS[new Date(at.slice(0, 10)).getUTCDay()]
  return dayLabel(at)
}

/** When something was last said, in a list: "4:30 PM" today, else "Yesterday", "Fri", "Nov 12". */
export function whenLabel(at: string, now: string): string {
  const days = daysBetween(at, now)
  if (days === 0) return clockLabel(at)
  if (days < 7) return dayLine(at, now).slice(0, days === 1 ? undefined : 3)
  return dayLabel(at)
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

/** A distance in whole miles, never under one: "34 mi from you". */
export function milesLabel(miles: number): string {
  return `${Math.max(1, Math.round(miles)).toLocaleString('en-US')} mi from you`
}

/** How many people a team has: "1 member", "4 members". */
export function membersLabel(count: number): string {
  return count === 1 ? '1 member' : `${count} members`
}

/** When someone was last in the hub, by the days since: "Active today", "Active 3 days ago". */
export function activeLabel(days: number): string {
  if (days < 2) return days < 1 ? 'Active today' : 'Active yesterday'
  return `Active ${days} days ago`
}

/** The line on a card: a description's first paragraph. */
export function lineOf(description: string): string {
  return description.split('\n\n')[0]
}
