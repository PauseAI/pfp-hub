'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { setAnnouncementDone } from '@/data/announcement'
import { readAnnouncementId } from '@/lib/announcement'
import { announcementPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

async function mark(formData: FormData, done: boolean): Promise<never> {
  const person = await requireInHub()
  const id = readAnnouncementId(formData.get('id'))
  const marked = id !== null && (await setAnnouncementDone(person, id, done))
  revalidatePath('/', 'layout')
  // One that is gone, or no task: Projects, which anyone in the hub has (the list is the admins').
  redirect(marked ? announcementPath(id) : '/projects')
}

/** Mark done, on the page of an announcement that is a task (rule 16). */
export async function markAnnouncementDone(formData: FormData): Promise<void> {
  await mark(formData, true)
}

/** Undo, on the page of an announcement marked done. */
export async function undoAnnouncementDone(formData: FormData): Promise<void> {
  await mark(formData, false)
}
