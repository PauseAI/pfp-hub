'use server'

import { revalidatePath } from 'next/cache'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  changeAnnouncement,
  draftAnnouncement,
  getAnnouncement,
  postAnnouncement,
  postDraft,
  removeDraft,
  takeDownAnnouncement,
} from '@/data/announcement'
import { readAnnouncement, readAnnouncementId } from '@/lib/announcement'
import { BACK_COOKIE, openerOf } from '@/lib/back'
import { hubToday } from '@/lib/days'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { ANNOUNCEMENTS_PATH, announcementPath } from '@/lib/links'
import { changed } from '@/lib/manage'
import { requireInHub } from '@/lib/session'

/** What a button of the announcement's form does besides saving what was typed. */
type Then = 'post' | 'draft' | 'takeDown'

/**
 * A button of the announcement's form (rule 16), which saves what was typed first (`CLAUDE.md`,
 * Layout, 10.5). `post`: Post, of a new one or a draft, which makes it current beside the current
 * ones; or Save, of one that is posted, which takes what its admin changed (`changed`) and keeps
 * who marked it done. `draft`: Save draft, of a new one or a draft, which nobody else reads;
 * never of one posted since its form was opened. `takeDown`: Take down, which leads to the list.
 * A saved one is shown on its page, a changed one where its form was opened from (Projects, its
 * bar's page, its own page, the list; lib/back.ts), and on its page where that is unknown. One
 * not saved comes back (lib/kept.ts).
 */
async function saveFrom(formData: FormData, then: Then): Promise<never> {
  const person = await requireInHub()
  const id = readAnnouncementId(formData.get('id'))
  const why: string[] = []
  const content = readAnnouncement(formData, undefined, why)
  if (!content) return sendBack(person, formData, why)
  const was = id === null ? null : await getAnnouncement(person, id)
  if (id !== null && !was) return sendBack(person, formData, [NO_LONGER])
  const posting = then === 'post' && (!was || was.draft)
  // A draft's form shows the last day it was saved with, which may have passed since: posted so,
  // it would be past at once.
  if (posting && content.showUntil !== null && content.showUntil < hubToday()) {
    return sendBack(person, formData, ['The last day to show it has passed.'])
  }
  if (then === 'takeDown' && !was?.current) {
    return sendBack(person, formData, ['This announcement is no longer current.'])
  }
  if (then === 'draft' && was && !was.draft) {
    return sendBack(person, formData, ['This announcement is no longer a draft.'])
  }
  const saved =
    id === null
      ? then === 'draft'
        ? await draftAnnouncement(person, content)
        : await postAnnouncement(person, content)
      : (await changeAnnouncement(person, id, changed(content, formData), then === 'draft')) && id
  if (!saved) return sendBack(person, formData, [NO_LONGER])
  // A draft that another admin posted in the meantime stays as they posted it.
  if (posting && was) await postDraft(person, saved)
  if (then === 'takeDown') await takeDownAnnouncement(person, saved)
  revalidatePath('/', 'layout')
  if (then === 'takeDown') redirect(ANNOUNCEMENTS_PATH)
  const back = (await cookies()).get(BACK_COOKIE)?.value
  redirect((id !== null && openerOf('/announcement', back)) || announcementPath(saved))
}

/** Post, or Save of one that is posted, of the announcement's form. */
export async function save(formData: FormData): Promise<void> {
  await saveFrom(formData, 'post')
}

/** Save draft, of a new announcement's form and of a draft's. */
export async function saveDraft(formData: FormData): Promise<void> {
  await saveFrom(formData, 'draft')
}

/** Take down, in the current announcement's form: it is past from then on. */
export async function takeDown(formData: FormData): Promise<void> {
  await saveFrom(formData, 'takeDown')
}

/**
 * Delete, below a draft's form: the draft is gone, and the list of announcements opens. Of one
 * posted in the meantime, nothing is deleted, and the list shows it posted.
 */
export async function deleteDraft(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const id = readAnnouncementId(formData.get('id'))
  if (id !== null && (await removeDraft(person, id))) revalidatePath('/', 'layout')
  redirect(ANNOUNCEMENTS_PATH)
}
