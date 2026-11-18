'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { addGroup } from '@/data/manage'
import { discordFor, ensureGroupDiscordLogged, tieTypedChannel } from '@/lib/discord'
import { isProject } from '@/lib/kinds'
import { adminErrorsPath, groupPath } from '@/lib/links'
import { addedBy, OPEN, readContent, readNewSettings } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * "Create quest" (or local group, vacancy), of the form that adds one to the hub: an admin's,
 * by the data-access module's rule 11. Nothing of it is there before; then on to its page.
 * Where the lead or the Discord channel that was named could not be taken, it is there all
 * the same, and its Manage says so, where both are set.
 */
export async function create(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const adding = addedBy(formData)
  if (!adding) redirect('/manage')
  const { kind } = adding
  const content = readContent(adding, formData)
  const settings = readNewSettings(formData)
  if (!content || !settings) {
    const form = isProject(kind) && !adding.byApplication ? `${kind}&${OPEN}=on` : kind
    redirect(`/manage?kind=${form}&error=${content ? 'invalid' : 'content'}`)
  }
  const group = await addGroup(person, adding, content, settings)
  if (!group) redirect('/')
  // The bot ties the channel that was named; then it makes what the new group lacks of its
  // Discord role and channel, where it carries them (lib/kinds.ts): a project an admin adds
  // is listed.
  const carries = { kind, listed: isProject(kind), teamId: null, enrolls: null }
  const typed = discordFor(carries) ? oneLine(formData.get('discordChannel')) : ''
  const channel = await tieTypedChannel(group.id, typed)
  after(() => ensureGroupDiscordLogged(group.id))
  revalidatePath('/', 'layout')
  const errors = [group.leadUnknown ? 'new-lead' : null, channel].filter((error) => error !== null)
  redirect(errors.length > 0 ? adminErrorsPath(group, errors) : groupPath(group))
}
