'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { groupIdOf } from '@/data/discord'
import { addGroup } from '@/data/manage'
import { ensureGroupDiscordLogged } from '@/lib/discord'
import { managePath } from '@/lib/links'
import { readNew } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'

/**
 * Add, of the form that adds a stream, a local group, a vacancy or Quick actions to the hub
 * (Spec 15): an admin's, by the data-access module's rule 11. On to its Manage, to fill it.
 */
export async function add(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const added = readNew(formData)
  if (!added) redirect('/manage?error=1')
  const group = await addGroup(person, added.kind, added.name)
  if (!group) redirect('/')
  // The bot makes the Discord role and channel of a new stream or local group (Spec 23).
  after(async () => {
    const added = await groupIdOf(group.slug)
    if (added) await ensureGroupDiscordLogged(added.id)
  })
  revalidatePath('/', 'layout')
  redirect(managePath(group))
}
