'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { addGroup } from '@/data/manage'
import { contentFormPath } from '@/lib/links'
import { readNew } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'

/**
 * Add, of the form that adds a stream, a local group, a vacancy or Quick actions to the hub
 * (Spec 15): an admin's, by the data-access module's rule 11. On to the form of its content,
 * to fill it.
 */
export async function add(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const added = readNew(formData)
  if (!added) redirect('/manage?error=1')
  const group = await addGroup(person, added.kind, added.name)
  if (!group) redirect('/')
  revalidatePath('/', 'layout')
  redirect(contentFormPath(group))
}
