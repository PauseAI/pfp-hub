'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { setAnnouncement } from '@/data/announcement'
import { readAnnouncement } from '@/lib/announcement'
import { requireOnboarded } from '@/lib/session'

/** Save, of the announcement's form: an admin's, by rule 16. */
export async function save(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const content = readAnnouncement(formData)
  if (!content) redirect('/announcement?error=1')
  if (!(await setAnnouncement(person, content))) redirect('/')
  revalidatePath('/', 'layout')
  redirect('/announcement?saved=1')
}

/** Take down: no bar from now on. */
export async function takeDown(): Promise<void> {
  const person = await requireOnboarded()
  if (!(await setAnnouncement(person, null))) redirect('/')
  revalidatePath('/', 'layout')
  redirect('/announcement')
}
