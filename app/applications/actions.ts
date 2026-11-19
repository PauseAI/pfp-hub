'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { decideRequest, undoRequest } from '@/data/hub'
import { syncRolesLogged } from '@/lib/discord'
import { tellOfDecision } from '@/lib/hub'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// The admins' decisions on applications to the hub and on requests to become a member (the
// project ",create hub v2", Spec 7, 9, 19). Who may decide is the data-access module's (rules
// 23 and 26): for anybody else nothing changes, and the list is not found.

async function decide(formData: FormData, status: 'accepted' | 'rejected'): Promise<never> {
  const person = await requireInHub()
  const decision = await decideRequest(person, oneLine(formData.get('request')), status)
  // The person is told after the response (Spec 19).
  if (decision) after(() => tellOfDecision(decision))
  revalidatePath('/', 'layout')
  redirect('/applications')
}

/** Accept: an applicant is a trial member from now, a trial member a member. */
export async function acceptRequest(formData: FormData): Promise<void> {
  await decide(formData, 'accepted')
}

/** Reject, and Decline of a request to become a member: they may apply, or ask, again. */
export async function rejectRequest(formData: FormData): Promise<void> {
  await decide(formData, 'rejected')
}

/** Undo, of a decision: it waits again, and nobody is emailed. */
export async function undoRequestDecision(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const undone = await undoRequest(person, oneLine(formData.get('request')))
  // Whoever was accepted is out of the hub again: their Discord roles end with their memberships.
  if (undone) after(() => syncRolesLogged(undone.userId))
  revalidatePath('/', 'layout')
  redirect('/applications#decided')
}
