'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import {
  addStep,
  getManaged,
  moveStep,
  removeGroup,
  removeStep,
  updateContent,
  updateSettings,
  updateStep,
  type GroupPlace,
} from '@/data/manage'
import { decide, removeMember, undoDecision } from '@/data/memberships'
import { discordOfGroup } from '@/data/discord'
import { notifyApplicant } from '@/lib/applications'
import {
  dropGroupRoleLogged,
  ensureGroupDiscordLogged,
  syncLeadLogged,
  syncRolesLogged,
  tieTypedChannel,
} from '@/lib/discord'
import { isTeam } from '@/lib/kinds'
import { adminErrorsPath, managePath, stepFormPath, stepPath } from '@/lib/links'
import { changed, readContent, readSettings, readStep } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { oneLine } from '@/lib/text'

// The actions of Manage (Spec 18). Who may do what is the data-access module's (rules 10 and
// 11): here, whoever may not is sent to the main page, and nothing has changed. A form that
// cannot be saved comes back with `?error=` and says why; the browser has checked the same
// before (components/form.tsx), so that this only meets requests no form of ours sent. Of a
// form that is saved, only what its user changed is written (`changed`).
//
// Manage is one form, and every button in it saves what was typed before it does its own
// part (moving a step, opening a step's form, deciding an application): no button takes
// typed text away.

/**
 * Saves Manage's form: the content, and for admins the lead, the address and the Discord
 * channel. Returns where the group now is; a form that cannot be saved goes back to Manage,
 * saying why: of what admins set, each value that was not taken, in Admin.
 */
async function save(formData: FormData): Promise<GroupPlace> {
  const person = await requireOnboarded()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) redirect('/')
  const content = readContent(group, formData)
  if (!content) redirect(`${managePath(group)}?error=content`)
  if (!(await updateContent(person, group.id, changed(content, formData)))) redirect('/')
  let place: GroupPlace = group
  if (person.isAdmin) {
    const settings = readSettings(formData)
    const saved = settings
      ? await updateSettings(person, group.id, changed(settings, formData))
      : 'invalid'
    if (!saved) redirect('/')
    if (typeof saved !== 'string') {
      place = saved
      const lead = changed(settings!, formData).leadEmail
      if (lead) after(() => syncLeadLogged(group.id))
    }
    // The channel that was named, if any: the bot ties it to the group (Spec 23).
    const channel = await tieTypedChannel(group.id, oneLine(formData.get('discordChannel')))
    const refused = typeof saved === 'string' ? saved : null
    const errors = [refused, channel].filter((error) => error !== null)
    if (errors.length > 0) {
      revalidatePath('/', 'layout')
      redirect(adminErrorsPath(place, errors))
    }
    // What carries a Discord role and channel gets what it lacks of them.
    after(() => ensureGroupDiscordLogged(group.id))
  }
  revalidatePath('/', 'layout')
  return place
}

/** Save: back to Manage, which says so. */
export async function saveManage(formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(`${managePath(group)}?saved=1`)
}

/** A step's line in the list, or "Add a step": on to that step's form, or a new one's. */
export async function openStep(stepId: string, formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(stepFormPath(group, oneLine(stepId) || undefined))
}

async function move(stepId: string, formData: FormData, by: -1 | 1): Promise<never> {
  const saved = await save(formData)
  const person = await requireOnboarded()
  const group = await moveStep(person, oneLine(stepId), by)
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(saved)}#steps` : '/')
}

/** A step's way up in the list of Manage. */
export async function moveStepUp(stepId: string, formData: FormData): Promise<void> {
  await move(stepId, formData, -1)
}

/** And down. */
export async function moveStepDown(stepId: string, formData: FormData): Promise<void> {
  await move(stepId, formData, 1)
}

/**
 * Save, of a step's form. A new step goes to the end of the list, and back to it, where the
 * next one is added; a step that was changed is shown on its page.
 */
export async function saveStep(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) redirect('/')
  const stepId = oneLine(formData.get('step'))
  const step = readStep(formData)
  if (!step) redirect(`${stepFormPath(group, stepId)}${stepId ? '&' : '?'}error=1`)
  const saved = stepId ? await updateStep(person, stepId, changed(step, formData)) : null
  if (!stepId) await addStep(person, group.id, step)
  revalidatePath('/', 'layout')
  redirect(saved ? stepPath(saved, saved.number) : `${managePath(group)}#steps`)
}

/** Remove, in a step's form. */
export async function deleteStep(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const group = await removeStep(person, oneLine(formData.get('step')))
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#steps` : '/')
}

/** Remove from the hub: an admin takes the group out, with all that hangs on it. */
export async function deleteGroup(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const groupId = oneLine(formData.get('group'))
  const discord = await discordOfGroup(groupId)
  const kind = await removeGroup(person, groupId)
  // Its Discord role goes with it; the channel stays, for the server's admins only.
  if (kind) after(() => dropGroupRoleLogged(discord?.discordRoleId ?? null))
  revalidatePath('/', 'layout')
  redirect(kind === 'vacancy' ? '/vacancies' : kind && isTeam(kind) ? '/groups' : '/')
}

async function decideApplication(
  membershipId: string,
  formData: FormData,
  status: 'member' | 'rejected',
): Promise<never> {
  const saved = await save(formData)
  const person = await requireOnboarded()
  const decision = await decide(person, oneLine(membershipId), status)
  // The applicant is told after the response (Spec 14, 16).
  if (decision) after(() => notifyApplicant(decision))
  if (decision?.status === 'member') after(() => syncRolesLogged(decision.applicant.id))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#applications`)
}

/** Accept, of an application that waits. */
export async function acceptApplication(membershipId: string, formData: FormData): Promise<void> {
  await decideApplication(membershipId, formData, 'member')
}

/** Reject, of an application that waits. */
export async function rejectApplication(membershipId: string, formData: FormData): Promise<void> {
  await decideApplication(membershipId, formData, 'rejected')
}

/** Remove, beside a member: they are in the group no more, and nobody is emailed. */
export async function removeMemberOf(userId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireOnboarded()
  const member = oneLine(userId)
  // Their Discord role ends with the membership (Spec 23).
  const group = oneLine(formData.get('group'))
  if (await removeMember(person, group, member)) after(() => syncRolesLogged(member))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#members`)
}

/** Undo, of a decided application: it waits again, and nobody is emailed. */
export async function undoApplication(membershipId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireOnboarded()
  const undone = await undoDecision(person, oneLine(membershipId))
  if (undone) after(() => syncRolesLogged(undone.userId))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#applications`)
}
