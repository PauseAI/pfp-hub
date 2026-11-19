'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { setResources } from '@/data/resources'
import { changed, TEXT_MAX } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { markdown } from '@/lib/text'

/**
 * Save, of the Resources page's form: an admin's, by rule 16. It writes the text only if it
 * was changed in the form, so that a form that stood open takes back nothing saved since.
 */
export async function saveResources(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const { text } = changed({ text: markdown(formData.get('text')) }, formData)
  if (text !== undefined) {
    if (Array.from(text).length > TEXT_MAX) redirect('/resources/edit?error=1')
    if (!(await setResources(person, text))) redirect('/')
  }
  revalidatePath('/', 'layout')
  redirect('/resources')
}
