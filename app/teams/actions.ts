'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { createCommunity, requestLocalGroup } from '@/data/teams'
import { ensureGroupDiscordLogged } from '@/lib/discord'
import { tellAdminsOfRequest } from '@/lib/hub'
import { becomeGroupPath, groupPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { readCommunity, readLocalGroupRequest } from '@/lib/teams'
import { oneLine } from '@/lib/text'

// What only a team has (the project ",create hub v2", Spec 14.8, 15, 17; P 18, 19): creating a
// local community, and a community's application to become a local group. Joining, applying,
// leaving and withdrawing are app/projects/actions.ts, for projects and teams alike.

/**
 * "Create community" (rule 42): the community exists, its creator is in it, and its page
 * opens. The bot makes its Discord role and private channel after the response (Spec 17), and
 * gives the role to its creator.
 */
export async function createLocalCommunity(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const read = readCommunity(formData)
  const community = read && (await createCommunity(person, read))
  if (!community) redirect('/teams/new?error=1')
  after(() => ensureGroupDiscordLogged(community.id))
  revalidatePath('/', 'layout')
  redirect(groupPath(community))
}

/**
 * "Send application", of a community's application to become a local group (rule 43): the
 * request waits, and the admins are told (Spec 19).
 */
export async function askLocalGroup(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const community = { kind: 'local_community' as const, slug: oneLine(formData.get('slug')) }
  const read = readLocalGroupRequest(formData)
  if (!read) redirect(`${becomeGroupPath(community)}?error=1`)
  if (await requestLocalGroup(person, community.slug, read.leadId, read.text)) {
    after(() => tellAdminsOfRequest('local_group'))
  }
  revalidatePath('/', 'layout')
  redirect(groupPath(community))
}
