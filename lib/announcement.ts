import { hubToday, isDay } from './days'
import { mark } from './manage'
import { markdown, oneLine, refuse } from './text'

// An announcement (data/announcement.ts): what its form may hold.

/**
 * A title; instructions, markdown, empty for none; whether it is a task; and the last day it is
 * also the bar below the top bar of every page, null for none.
 */
export type AnnouncementContent = {
  title: string
  body: string
  isTask: boolean
  barUntil: string | null
}

/**
 * The announcement's form: a title, the rest as it is, and a last day of the bar, if any, not
 * before the hub's today, unless the form showed that day already (its mark, `Marks` in
 * components/form.tsx): the one being changed keeps the bar that ended. Null unless all of it
 * is sound; `why` says why not.
 */
export function readAnnouncement(
  form: FormData,
  today = hubToday(),
  why: string[] = [],
): AnnouncementContent | null {
  const title = oneLine(form.get('title'))
  const barUntil = oneLine(form.get('barUntil')) || null
  const shown = oneLine(form.get('was.barUntil')) === mark(barUntil)
  const refused = refuse(why, [
    !title && 'The title is empty.',
    barUntil !== null && !isDay(barUntil) && 'The last day of the bar is no day.',
    barUntil !== null &&
      isDay(barUntil) &&
      barUntil < today &&
      !shown &&
      'The last day of the bar has passed.',
  ])
  if (refused) return null
  return { title, body: markdown(form.get('body')), isTask: form.get('isTask') === 'on', barUntil }
}

/** An announcement's id, as an address or a form names it; null for anything else. */
export function readAnnouncementId(value: unknown): number | null {
  const typed = oneLine(value)
  return /^[1-9]\d{0,8}$/.test(typed) ? Number(typed) : null
}
