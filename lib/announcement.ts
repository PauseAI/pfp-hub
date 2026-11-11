import { readLink } from './manage'
import { oneLine } from './text'

// The announcement bar (data/announcement.ts): what its form may hold, and the hub's day.

export const ANNOUNCEMENT_MAX = 160

/**
 * The hub's day, YYYY-MM-DD, in Pacific time: an announcement shows through its last day
 * everywhere in the contiguous US.
 */
export function hubToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(now)
}

export type AnnouncementContent = { text: string; url: string | null; lastDay: string }

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** The announcement's form: a text, a link if any, a last day not before today. */
export function readAnnouncement(form: FormData, today = hubToday()): AnnouncementContent | null {
  const text = oneLine(form.get('text'))
  const url = readLink(form.get('url'))
  const lastDay = oneLine(form.get('lastDay'))
  if (!text || Array.from(text).length > ANNOUNCEMENT_MAX || url === undefined) return null
  if (!DAY.test(lastDay) || Number.isNaN(Date.parse(lastDay)) || lastDay < today) return null
  return { text, url, lastDay }
}
