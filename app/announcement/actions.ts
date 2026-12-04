'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  changeAnnouncement,
  getAnnouncement,
  postAnnouncement,
  takeDownAnnouncement,
} from '@/data/announcement'
import { readAnnouncement, readAnnouncementId } from '@/lib/announcement'
import { BACK_COOKIE, openerOf } from '@/lib/back'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { ANNOUNCEMENTS_PATH, announcementPath } from '@/lib/links'
import { changed } from '@/lib/manage'
import { requireInHub } from '@/lib/session'

/**
 * Save, of the announcement's form (rule 16): a new one is posted, current from then on, and the
 * current ones are taken down unless its box keeps them up; one that was changed takes what its
 * admin changed (`changed`). A new one is shown on its page, a changed one where its form was opened
 * from (Projects, its bar's page, its own page; lib/back.ts), and on its page where that is unknown.
 * One not saved comes back (lib/kept.ts). `andTakeDown`: Take down, which saves what was typed
 * first (`CLAUDE.md`, Layout, 10.5), and leads to the list.
 */
async function saveFrom(formData: FormData, andTakeDown: boolean): Promise<never> {
  const person = await requireInHub()
  const id = readAnnouncementId(formData.get('id'))
  const why: string[] = []
  const content = readAnnouncement(formData, undefined, why)
  if (!content) return sendBack(person, formData, why)
  if (andTakeDown && (id === null || !(await getAnnouncement(person, id))?.current)) {
    return sendBack(person, formData, ['This announcement is no longer current.'])
  }
  const saved =
    id === null
      ? await postAnnouncement(person, content, formData.get('keep') === 'on')
      : (await changeAnnouncement(person, id, changed(content, formData))) && id
  if (!saved) return sendBack(person, formData, [NO_LONGER])
  if (andTakeDown) await takeDownAnnouncement(person, saved)
  revalidatePath('/', 'layout')
  if (andTakeDown) redirect(ANNOUNCEMENTS_PATH)
  const back = (await cookies()).get(BACK_COOKIE)?.value
  redirect((id !== null && openerOf('/announcement', back)) || announcementPath(saved))
}

/** Post, or Save, of the announcement's form. */
export async function save(formData: FormData): Promise<void> {
  await saveFrom(formData, false)
}

/** Take down, in the current announcement's form: none is current from then on. */
export async function takeDown(formData: FormData): Promise<void> {
  await saveFrom(formData, true)
}
