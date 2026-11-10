'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { joinQuickActions } from '@/data/memberships'
import { setStepDone } from '@/data/progress'
import { groupPath, stepPath } from '@/lib/links'
import { requireOnboarded } from '@/lib/session'
import { oneLine } from '@/lib/text'

// Each action changes what other pages show too (the main page's cards): `revalidatePath`
// makes the browser fetch every page afresh, also on the way back.

/** The Join button of Quick actions (Spec 13): in at once, no application. */
export async function join(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const slug = oneLine(formData.get('slug'))
  const joined = await joinQuickActions(person, slug)
  revalidatePath('/', 'layout')
  redirect(joined ? groupPath({ kind: 'quick_actions', slug }) : '/')
}

async function mark(formData: FormData, done: boolean): Promise<never> {
  const person = await requireOnboarded()
  const step = await setStepDone(person, oneLine(formData.get('step')), done)
  revalidatePath('/', 'layout')
  redirect(step ? stepPath(step, step.number) : '/')
}

/** Mark done, on a step's page (Spec 11). */
export async function markDone(formData: FormData): Promise<void> {
  await mark(formData, true)
}

/** Undo, on the page of a step marked done. */
export async function undoDone(formData: FormData): Promise<void> {
  await mark(formData, false)
}
