'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { addGroup } from '@/data/manage'
import { discordFor, ensureGroupDiscordLogged, tieTypedChannel } from '@/lib/discord'
import { adminErrorsPath, groupPath } from '@/lib/links'
import { addedKind, OPEN, readContent, readNewSettings } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * "Create stream" (or local group, vacancy), of the form that adds
 * one to the hub (Spec 15): an admin's, by the data-access module's rule 11. Nothing of it is
 * there before; then on to its page. Where the lead or the Discord channel that was named could not be
 * taken, it is there all the same, and its Manage says so, where both are set.
 */
export async function create(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const kind = addedKind(formData)
  if (!kind) redirect('/manage')
  const content = readContent(kind, formData)
  const settings = readNewSettings(formData)
  if (!content || !settings) {
    const form = kind === 'quick_actions' ? `stream&${OPEN}=on` : kind
    redirect(`/manage?kind=${form}&error=${content ? 'invalid' : 'content'}`)
  }
  const group = await addGroup(person, kind, content, settings)
  if (!group) redirect('/')
  // The bot ties the channel that was named; then it makes what a new stream or local group
  // lacks of its Discord role and channel (Spec 23). A stream without application has none:
  // its form hides the field, but may still send what was typed into it before.
  const typed = discordFor(kind) ? oneLine(formData.get('discordChannel')) : ''
  const channel = await tieTypedChannel(group.id, typed)
  after(() => ensureGroupDiscordLogged(group.id))
  revalidatePath('/', 'layout')
  const errors = [group.leadUnknown ? 'new-lead' : null, channel].filter((error) => error !== null)
  redirect(errors.length > 0 ? adminErrorsPath(group, errors) : groupPath(group))
}
