// The reader's time zone (the vault's project ",implement messaging in the hub", Spec 15): the
// browser's own, which the hub notes as it notes the theme, in a cookie that a small script
// sets (components/messages/zone.tsx) and the pages of Messages read. Before it knows it, the
// zone of the reader's ZIP code's state (`zoneOf` in components/messages/view.tsx). Neither a
// script nor the browser's own clock words a time: the server does, so that a page reads the
// same with scripts off.

/** The cookie that keeps the browser's time zone, for a year. */
export const ZONE_COOKIE = 'tz'

/** A time zone that a cookie holds, if it is one the hub can word a time in; else none. */
export function zoneIn(value: string | undefined): string | undefined {
  if (!value || value.length > 64 || !/^[A-Za-z][A-Za-z0-9_+\-/]*$/.test(value)) return undefined
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return value
  } catch {
    return undefined
  }
}
