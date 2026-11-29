import { hubToday, isDay } from './days'
import { readLink } from './manage'
import { oneLine, refuse } from './text'

// The announcement bar (data/announcement.ts): what its form may hold.

export type AnnouncementContent = { text: string; url: string | null; lastDay: string }

/**
 * The announcement's form: a text, a link if any, a last day not before the hub's today. Null
 * unless all of it is sound; `why` says why not.
 */
export function readAnnouncement(
  form: FormData,
  today = hubToday(),
  why: string[] = [],
): AnnouncementContent | null {
  const text = oneLine(form.get('text'))
  const url = readLink(form.get('url'))
  const lastDay = oneLine(form.get('lastDay'))
  const refused = refuse(why, [
    !text && 'The text is empty.',
    url === undefined && 'The link starts with https://.',
    !isDay(lastDay) && 'The last day is no day.',
    isDay(lastDay) && lastDay < today && 'The last day has passed.',
  ])
  return refused || url === undefined ? null : { text, url, lastDay }
}
