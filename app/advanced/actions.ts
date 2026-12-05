'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { pickCircleTemplates } from '@/data/projects'
import { changed } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * Save of "Default templates for new local circles", on Advanced (rule 67): of the templates
 * the form showed, each named by its mark (`was.<address>`: `Marks`), every box that was changed
 * in it picks its template for the local circles created from now on, or unpicks it; the others
 * stay as another admin may have left them meanwhile. Who may is the data-access module's: for
 * anybody but an admin nothing changes, and Advanced is no page of theirs.
 */
export async function saveCircleTemplates(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const shown = [...formData.keys()].flatMap((key) =>
    key.startsWith('was.') ? [key.slice('was.'.length)] : [],
  )
  const ticked = Object.fromEntries(
    shown.map((slug) => [slug, oneLine(formData.get(`pick.${slug}`)) === 'on']),
  )
  const saved = await pickCircleTemplates(person, changed(ticked, formData))
  if (saved) revalidatePath('/', 'layout')
  redirect(saved ? '/advanced?saved=1' : '/advanced')
}
