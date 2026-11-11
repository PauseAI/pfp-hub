'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { getGroup } from '@/data/groups'
import { applyTo } from '@/data/memberships'
import { notifyReviewers, readApplication } from '@/lib/applications'
import { applyPath, groupPath } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * Send, on the apply page (Spec 14, 16): the application waits, its lead (or the core team)
 * is told after the response, and the group's page says what follows. One that cannot be sent
 * (the person is in or waits already, or leads it) goes to the group's page as it is.
 */
export async function sendApplication(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const group = await getGroup(person, oneLine(formData.get('slug')))
  if (!group) redirect('/')
  const written = readApplication(group, formData)
  if (!written) redirect(`${applyPath(group)}?error=1`)
  const application = await applyTo(person, group.id, written.text, written.answers)
  if (application) after(() => notifyReviewers(application))
  revalidatePath('/', 'layout')
  redirect(groupPath(group))
}
