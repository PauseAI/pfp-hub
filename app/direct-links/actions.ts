'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { changeLastDay, createLink, endLink } from '@/data/direct-links'
import { hubToday, isDay } from '@/lib/days'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { oneLine, refuse } from '@/lib/text'

/** Why a last day is refused: none, or one that has passed. Null for a day today or later. */
const lastDayRefused = (lastDay: string) =>
  !isDay(lastDay)
    ? 'The last day is no day.'
    : lastDay < hubToday()
      ? 'The last day has passed: it is today or later.'
      : null

/**
 * "Create link", of the admins' form (the project ",create hub v2", Spec 8): a label, the
 * page it leads on to, if any, and its last day, today or later. Who may is the data-access
 * module's (rule 25): for anybody else nothing is made. A form that is not saved comes back
 * as it was sent, saying why (lib/kept.ts).
 */
export async function makeLink(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const label = oneLine(formData.get('label'))
  const lastDay = oneLine(formData.get('lastDay'))
  const why: string[] = []
  const refused = refuse(why, [!label && 'The label is empty.', lastDayRefused(lastDay)])
  if (refused) return sendBack(person, formData, why)
  const link = await createLink(person, {
    label,
    slug: oneLine(formData.get('page')) || null,
    lastDay,
  })
  if (!link) return sendBack(person, formData, [NO_LONGER])
  revalidatePath('/', 'layout')
  redirect('/direct-links')
}

/**
 * Save of a link's last day, beside a link that has not been ended: today or later. One that
 * is not saved, and for anybody but an admin (rule 25), comes back as it was typed, saying why.
 */
export async function saveLastDay(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const lastDay = oneLine(formData.get('lastDay'))
  const refused = lastDayRefused(lastDay)
  if (refused) return sendBack(person, formData, [refused])
  if (!(await changeLastDay(person, oneLine(formData.get('link')), lastDay))) {
    return sendBack(person, formData, [NO_LONGER])
  }
  revalidatePath('/', 'layout')
  redirect('/direct-links')
}

/** End, beside a link that lets people in: it lets nobody in from now. */
export async function endDirectLink(formData: FormData): Promise<void> {
  const person = await requireInHub()
  await endLink(person, oneLine(formData.get('link')))
  revalidatePath('/', 'layout')
  redirect('/direct-links')
}
