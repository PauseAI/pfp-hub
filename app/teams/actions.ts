'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { addGroup } from '@/data/manage'
import { sendMessage } from '@/data/messages'
import { createCommunity, getTeam, requestLocalGroup } from '@/data/teams'
import { forgetGroupInvite } from '@/lib/group-invite'
import { emailNearby, tellAdminsOfNewGroup, tellAdminsOfRequest } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { adminErrorsPath, channelPath, groupPath, helloPath, pageAfterSignIn } from '@/lib/links'
import { addedBy, readContent, readNewSettings } from '@/lib/manage'
import { NOT_SENT, readKey, readMessage } from '@/lib/messages'
import { requireInHub } from '@/lib/session'
import { readCommunity, readLocalGroupRequest } from '@/lib/teams'
import { oneLine } from '@/lib/text'

// What only a team has (the project ",create hub v2", Spec 14.8, 15, 18, 19; P 18, 19): an
// admin's adding a national team or local group, creating a local community, a community's
// application to become a local group, saying hello in a local circle's channel after starting
// or joining it, and saying no to a local group's invitation (rule 52). Joining, applying, leaving and withdrawing are
// app/projects/actions.ts, for projects and teams alike. A form that is not saved comes back
// as it was sent, saying why (`sendBack` in lib/kept.ts).

/**
 * "Start local circle" (rule 42): a local circle exists, its creator is in it,
 * and its page opens, with the box that offers them to write a welcome in its channel
 * (`helloPath`). Every admin is emailed after the response (Spec 19), once: not for the
 * same form sent twice. It gets no Discord role or channel (Spec 17.3).
 */
export async function createLocalCommunity(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const read = readCommunity(formData, why)
  if (!read) return sendBack(person, formData, why)
  const community = await createCommunity(person, read)
  if (!community) return sendBack(person, formData, ['You are in a local group or circle already.'])
  if (community.created) after(() => tellAdminsOfNewGroup(person, community))
  revalidatePath('/', 'layout')
  redirect(helloPath(community, 'started'))
}

/**
 * Send, of the box on a local circle's page right after somebody started or joined it
 * (components/team-view.tsx, `HelloBox`): their message, written into its channel as the
 * channel's box writes one (rule 56; its limits, M 14), under the id the box made (`key`),
 * and then the channel. One that is not sent comes back in the box, with why.
 */
export async function sayHello(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const channel = oneLine(formData.get('channel'))
  const text = readMessage(formData.get('text'))
  if (!text) return sendBack(person, formData, ['The message is empty.'])
  const sent = await sendMessage(person, channel, text, readKey(formData.get('key')))
  if (sent !== 'sent') return sendBack(person, formData, [NOT_SENT[sent ?? 'gone']])
  revalidatePath('/', 'layout')
  redirect(channelPath(channel))
}

/**
 * "Send application", of a community's application to become a local group (rule 43): the
 * request waits, and the admins are told (Spec 19).
 */
export async function askLocalGroup(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const community = { kind: 'local_community' as const, slug: oneLine(formData.get('slug')) }
  const why: string[] = []
  const read = readLocalGroupRequest(formData, why)
  if (!read) return sendBack(person, formData, why)
  if (await requestLocalGroup(person, community.slug, read.leadId, read.text)) {
    after(() => tellAdminsOfRequest('local_group'))
  } else if ((await getTeam(person, community.slug))?.becoming === 'open') {
    // Not sent twice, nor another member's that waits, which the group's page says: whoever
    // was named has left the group meanwhile.
    return sendBack(person, formData, ['Whoever you named to lead it is no longer in the group.'])
  }
  revalidatePath('/', 'layout')
  redirect(groupPath(community))
}

/**
 * "Not now", beside the invitation to a team below the top bar (rule 52): it is
 * forgotten, and the page it stood on (`back`, a page of the hub) shows again, without it.
 */
export async function dismissGroupInvite(formData: FormData): Promise<void> {
  await requireInHub()
  await forgetGroupInvite()
  revalidatePath('/', 'layout')
  redirect(pageAfterSignIn(oneLine(formData.get('back'))))
}

/**
 * "Create national team" (or local group), of an admin's form of a new team (the project
 * ",create hub v2", Spec 18; app/teams/new/page.tsx at `?kind=`): an admin's, by the data-access
 * module's rule 11. Nothing of it is there before; then on to its page. Where the lead that was
 * named could not be taken, it is there all the same, and its Manage says so, where the lead is
 * set, with what was typed. A local group added with its lead, established, is emailed to the
 * members within 40 miles (rule 64), which its page then says. Nothing of it goes on Discord
 * (since 2026-12-01): it talks in its channel in Messages.
 */
export async function createTeam(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const adding = addedBy(formData)
  if (!adding) redirect('/teams')
  const why: string[] = []
  const content = readContent(adding, formData, undefined, why)
  const settings = readNewSettings(formData, why)
  if (!content || !settings) return sendBack(person, formData, why)
  const group = await addGroup(person, adding, content, settings)
  if (!group) return sendBack(person, formData, [NO_LONGER])
  const emailed = await emailNearby(person, group.id)
  revalidatePath('/', 'layout')
  if (group.leadUnknown) return sendBack(person, formData, [], adminErrorsPath(group, ['new-lead']))
  redirect(`${groupPath(group)}${emailed > 0 ? `?emailed=${emailed}` : ''}`)
}
