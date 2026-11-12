import { hubToday, isDay } from './days'
import { readLink } from './manage'
import { oneLine } from './text'

// The announcement bar (data/announcement.ts): what its form may hold.

export const ANNOUNCEMENT_MAX = 160

export type AnnouncementContent = { text: string; url: string | null; lastDay: string }

/** The announcement's form: a text, a link if any, a last day not before the hub's today. */
export function readAnnouncement(form: FormData, today = hubToday()): AnnouncementContent | null {
  const text = oneLine(form.get('text'))
  const url = readLink(form.get('url'))
  const lastDay = oneLine(form.get('lastDay'))
  if (!text || Array.from(text).length > ANNOUNCEMENT_MAX || url === undefined) return null
  if (!isDay(lastDay) || lastDay < today) return null
  return { text, url, lastDay }
}
