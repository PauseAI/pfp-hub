'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { createCommunity, requestLocalGroup } from '@/data/teams'
import { forgetGroupInvite } from '@/lib/group-invite'
import { tellAdminsOfNewGroup, tellAdminsOfRequest } from '@/lib/hub'
import { becomeGroupPath, groupPath, pageAfterSignIn } from '@/lib/links'
import { requireInHub } from '@/lib/session'
import { readCommunity, readLocalGroupRequest } from '@/lib/teams'
import { oneLine } from '@/lib/text'

// What only a team has (the project ",create hub v2", Spec 14.8, 15, 19; P 18, 19): creating a
// local community, a community's application to become a local group, and saying no to a local
// group's invitation (rule 52). Joining, applying,
// leaving and withdrawing are app/projects/actions.ts, for projects and teams alike.

/**
 * "Create local group" (rule 42): a forming local group exists, its creator is in it, and its
 * page opens. Every admin is emailed after the response (Spec 19), once: not for the same form
 * sent twice. It gets no Discord role or channel (Spec 17.3).
 */
export async function createLocalCommunity(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const read = readCommunity(formData)
  const community = read && (await createCommunity(person, read))
  if (!community) redirect('/teams/new?error=1')
  if (community.created) after(() => tellAdminsOfNewGroup(person, community))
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

/**
 * "Not now", beside the invitation to a local group below the top bar (rule 52): it is
 * forgotten, and the page it stood on (`back`, a page of the hub) shows again, without it.
 */
export async function dismissGroupInvite(formData: FormData): Promise<void> {
  await requireInHub()
  await forgetGroupInvite()
  revalidatePath('/', 'layout')
  redirect(pageAfterSignIn(oneLine(formData.get('back'))))
}
