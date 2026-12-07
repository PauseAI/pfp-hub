import { hubToday, isDay } from './days'
import { mark } from './manage'
import { markdown, oneLine, refuse } from './text'

// An announcement (data/announcement.ts): what its form may hold.

/**
 * A title; instructions, markdown, empty for none; whether it is a task; whether it is the bar
 * below the top bar of every page rather than a line on Projects; and the last day it shows,
 * null for until it is taken down.
 */
export type AnnouncementContent = {
  title: string
  body: string
  isTask: boolean
  bar: boolean
  showUntil: string | null
}

/**
 * The announcement's form: a title, the rest as it is, and a last day, if any, not before the
 * hub's today, unless the form showed that day already (its mark, `Marks` in
 * components/form.tsx): the one being changed keeps a last day that has passed. Null unless all
 * of it is sound; `why` says why not.
 */
export function readAnnouncement(
  form: FormData,
  today = hubToday(),
  why: string[] = [],
): AnnouncementContent | null {
  const title = oneLine(form.get('title'))
  const showUntil = oneLine(form.get('showUntil')) || null
  const shown = oneLine(form.get('was.showUntil')) === mark(showUntil)
  const refused = refuse(why, [
    !title && 'The title is empty.',
    showUntil !== null && !isDay(showUntil) && 'The last day to show it is no day.',
    showUntil !== null &&
      isDay(showUntil) &&
      showUntil < today &&
      !shown &&
      'The last day to show it has passed.',
  ])
  if (refused) return null
  return {
    title,
    body: markdown(form.get('body')),
    isTask: form.get('isTask') === 'on',
    bar: form.get('bar') === 'on',
    showUntil,
  }
}

/** An announcement's id, as an address or a form names it; null for anything else. */
export function readAnnouncementId(value: unknown): number | null {
  const typed = oneLine(value)
  return /^[1-9]\d{0,8}$/.test(typed) ? Number(typed) : null
}
