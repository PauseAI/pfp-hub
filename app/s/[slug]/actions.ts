'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { admitAdmin, joinOpen, leave } from '@/data/memberships'
import { setStepDone } from '@/data/progress'
import { syncRolesLogged } from '@/lib/discord'
import { groupPath, stepPath } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'
import { oneLine } from '@/lib/text'

// Each action changes what other pages show too (the main page's cards): `revalidatePath`
// makes the browser fetch every page afresh, also on the way back.

/** The Join button of what anybody joins (rule 7): in at once. */
export async function join(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const group = await joinOpen(person, oneLine(formData.get('slug')))
  // A member from here on: their Discord role begins, where the group carries one.
  if (group) after(() => syncRolesLogged(person.id))
  revalidatePath('/', 'layout')
  redirect(group ? groupPath(group) : '/')
}

/**
 * "Join stream" or "Join group", which an admin has on what others apply to and they are no
 * member of (rule 17): in at once.
 */
export async function joinAsAdmin(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const group = await admitAdmin(person, oneLine(formData.get('slug')))
  // A member from here on: their Discord role begins.
  if (group) after(() => syncRolesLogged(person.id))
  revalidatePath('/', 'layout')
  redirect(group ? groupPath(group) : '/')
}

/**
 * Leave and Withdraw (rule 21), on the page of what the person is in or waits on: out, and back
 * to that page, where Apply (or Join) stands again.
 */
async function leaveAs(formData: FormData, status: 'pending' | 'member'): Promise<never> {
  const person = await requireOnboarded()
  const group = await leave(person, oneLine(formData.get('slug')), status)
  // A member's Discord role ends with the membership; an application that waits has none.
  if (group && status === 'member') after(() => syncRolesLogged(person.id))
  revalidatePath('/', 'layout')
  redirect(group ? groupPath(group) : '/')
}

/** Leave, at the foot of the page of a project or a team the person is a member of. */
export async function leaveGroup(formData: FormData): Promise<void> {
  await leaveAs(formData, 'member')
}

/** Withdraw, below an application that waits. */
export async function withdrawApplication(formData: FormData): Promise<void> {
  await leaveAs(formData, 'pending')
}

async function mark(formData: FormData, done: boolean): Promise<never> {
  const person = await requireOnboarded()
  const step = await setStepDone(person, oneLine(formData.get('step')), done)
  revalidatePath('/', 'layout')
  redirect(step ? stepPath(step, step.number) : '/')
}

/** Mark done (an event's "I’ve RSVPed"), on a step's page (Spec 11). */
export async function markDone(formData: FormData): Promise<void> {
  await mark(formData, true)
}

/** Undo, on the page of a step marked done. */
export async function undoDone(formData: FormData): Promise<void> {
  await mark(formData, false)
}
