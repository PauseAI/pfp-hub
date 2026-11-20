'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { decideRequest } from '@/data/hub'
import { decide as decideApplication } from '@/data/memberships'
import { decideGroupRequest } from '@/data/requests'
import { notifyApplicant } from '@/lib/applications'
import { syncGroupLogged, syncRolesLogged } from '@/lib/discord'
import { tellOfDecision, tellOfGroupDecision } from '@/lib/hub'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// The admins' decisions in their one list (the project ",create hub v2", Spec 7, 9, 14.3, 15,
// 19): on applications to the hub and requests to become a member; on requests to list a
// project and a community's application to become a local group; and on applications to lead
// a local group. Who may decide is the data-access module's (rules 13, 23, 26, 47 and 48):
// for anybody else nothing changes, and the list is not found. Each decision is told to the
// person after the response, and none is undone here (Spec 19).

/**
 * Accept or Reject (Decline) of a request, of a person's or of a project's or a team's: its
 * id says which. A project that is listed gets its Discord role and channel (Spec 17).
 */
async function decide(formData: FormData, status: 'accepted' | 'rejected'): Promise<never> {
  const person = await requireInHub()
  const id = oneLine(formData.get('request'))
  const decision = await decideRequest(person, id, status)
  if (decision) after(() => tellOfDecision(decision))
  // In the hub from here on: the Discord roles of what they were in before it begin (rule 15).
  if (decision?.status === 'accepted') after(() => syncRolesLogged(decision.person.id))
  const ofGroup = decision ? null : await decideGroupRequest(person, id, status)
  if (ofGroup) after(() => tellOfGroupDecision(ofGroup))
  if (ofGroup && status === 'accepted') after(() => syncGroupLogged(ofGroup.group.id))
  revalidatePath('/', 'layout')
  redirect('/applications')
}

/** Accept: an applicant is a trial member, a trial member a member; a project is listed; a community is a local group. */
export async function acceptRequest(formData: FormData): Promise<void> {
  await decide(formData, 'accepted')
}

/** Reject, and Decline: nothing changes, and they may apply, or ask, again. */
export async function rejectRequest(formData: FormData): Promise<void> {
  await decide(formData, 'rejected')
}

/**
 * Accept or Reject of an application to lead a local group (rule 13; Spec 15): Accept emails
 * "let's set up a call" in the admin's name and changes nothing in the hub. What was decided
 * stands in its Manage, with Undo.
 */
async function decideLead(formData: FormData, status: 'member' | 'rejected'): Promise<never> {
  const person = await requireInHub()
  const decision = await decideApplication(person, oneLine(formData.get('application')), status)
  if (decision) after(() => notifyApplicant(decision))
  revalidatePath('/', 'layout')
  redirect('/applications')
}

export async function acceptLead(formData: FormData): Promise<void> {
  await decideLead(formData, 'member')
}

export async function rejectLead(formData: FormData): Promise<void> {
  await decideLead(formData, 'rejected')
}
