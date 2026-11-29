'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { setAnnouncement } from '@/data/announcement'
import { readAnnouncement } from '@/lib/announcement'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { requireInHub } from '@/lib/session'

/** Save, of the announcement's form: an admin's, by rule 16. One not saved comes back (lib/kept.ts). */
export async function save(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const content = readAnnouncement(formData, undefined, why)
  if (!content) return sendBack(person, formData, why)
  if (!(await setAnnouncement(person, content))) return sendBack(person, formData, [NO_LONGER])
  revalidatePath('/', 'layout')
  redirect('/announcement?saved=1')
}

/** Take down: no bar from now on. */
export async function takeDown(): Promise<void> {
  const person = await requireInHub()
  if (!(await setAnnouncement(person, null))) redirect('/')
  revalidatePath('/', 'layout')
  redirect('/announcement')
}
