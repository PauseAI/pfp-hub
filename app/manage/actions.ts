'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { addGroup } from '@/data/manage'
import { ensureGroupDiscordLogged, tieTypedChannel } from '@/lib/discord'
import { adminErrorsPath, groupPath } from '@/lib/links'
import { addedBy, readContent, readNewSettings } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * "Create national team" (or local group), of the form that adds one to the hub (the project
 * ",create hub v2", Spec 18): an admin's, by the data-access module's rule 11. Nothing of it
 * is there before; then on to its page. Where the lead or the Discord channel that was named
 * could not be taken, it is there all the same, and its Manage says so, where both are set.
 */
export async function create(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const adding = addedBy(formData)
  if (!adding) redirect('/manage')
  const { kind } = adding
  const content = readContent(adding, formData)
  const settings = readNewSettings(formData)
  if (!content || !settings) {
    redirect(`/manage?kind=${kind}&error=${content ? 'invalid' : 'content'}`)
  }
  const group = await addGroup(person, adding, content, settings)
  if (!group) redirect('/')
  // The bot ties the channel that was named; then it makes what the new team lacks of its
  // Discord role and channel (Spec 17), and gives the role to its lead.
  const channel = await tieTypedChannel(group.id, oneLine(formData.get('discordChannel')))
  after(() => ensureGroupDiscordLogged(group.id))
  revalidatePath('/', 'layout')
  const errors = [group.leadUnknown ? 'new-lead' : null, channel].filter((error) => error !== null)
  redirect(errors.length > 0 ? adminErrorsPath(group, errors) : groupPath(group))
}
