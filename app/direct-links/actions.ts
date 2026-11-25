'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { changeLastDay, createLink, endLink } from '@/data/direct-links'
import { hubToday, isDay } from '@/lib/days'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

const LABEL_MAX = 100

/**
 * "Create link", of the admins' form (the project ",create hub v2", Spec 8): a label, the
 * page it leads on to, if any, and its last day, today or later. Who may is the data-access
 * module's (rule 25): for anybody else nothing is made.
 */
export async function makeLink(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const label = oneLine(formData.get('label'))
  const lastDay = oneLine(formData.get('lastDay'))
  const sound = label && Array.from(label).length <= LABEL_MAX && isDay(lastDay)
  if (!sound || lastDay < hubToday()) redirect('/direct-links?error=1')
  const link = await createLink(person, {
    label,
    slug: oneLine(formData.get('page')) || null,
    lastDay,
  })
  revalidatePath('/', 'layout')
  redirect(link ? '/direct-links' : '/')
}

/**
 * Save of a link's last day, beside a link that has not been ended: today or later. For a day
 * that no form sent, and for anybody but an admin (rule 25), nothing changes.
 */
export async function saveLastDay(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const lastDay = oneLine(formData.get('lastDay'))
  if (isDay(lastDay) && lastDay >= hubToday()) {
    await changeLastDay(person, oneLine(formData.get('link')), lastDay)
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
