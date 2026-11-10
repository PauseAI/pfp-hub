// How the pages word names, times, distances and links.

/** The first word of a name: how the hub greets. */
export function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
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
