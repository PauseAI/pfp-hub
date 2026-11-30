'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { addGroup } from '@/data/manage'
import { ensureGroupDiscordLogged, tieTypedChannel } from '@/lib/discord'
import { emailNearby } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { adminErrorsPath, groupPath } from '@/lib/links'
import { addedBy, readContent, readNewSettings } from '@/lib/manage'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * "Create national team" (or local group), of the form that adds one to the hub (the project
 * ",create hub v2", Spec 18): an admin's, by the data-access module's rule 11. Nothing of it
 * is there before; then on to its page. Where the lead or the Discord channel that was named
 * could not be taken, it is there all the same, and its Manage says so, where both are set,
 * with what was typed. A form that is not saved comes back as it was sent (lib/kept.ts). A local
 * group added with its lead, established, is emailed to the members within 50 miles (rule 64),
 * which its page then says.
 */
export async function create(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const adding = addedBy(formData)
  if (!adding) redirect('/manage')
  const why: string[] = []
  const content = readContent(adding, formData, undefined, why)
  const settings = readNewSettings(formData, why)
  if (!content || !settings) return sendBack(person, formData, why)
  const group = await addGroup(person, adding, content, settings)
  if (!group) return sendBack(person, formData, [NO_LONGER])
  // The bot ties the channel that was named; then it makes what the new team lacks of its
  // Discord role and channel (Spec 17), and gives the role to its lead.
  const channel = await tieTypedChannel(group.id, oneLine(formData.get('discordChannel')))
  after(() => ensureGroupDiscordLogged(group.id))
  const emailed = await emailNearby(person, group.id)
  revalidatePath('/', 'layout')
  const errors = [group.leadUnknown ? 'new-lead' : null, channel].filter((error) => error !== null)
  if (errors.length > 0) return sendBack(person, formData, [], adminErrorsPath(group, errors))
  redirect(`${groupPath(group)}${emailed > 0 ? `?emailed=${emailed}` : ''}`)
}
