'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { applyToHub, requestMembership } from '@/data/hub'
import { updateOwnProfile } from '@/data/profiles'
import { inHub } from '@/data/rules'
import { tellAdminsOfRequest } from '@/lib/hub'
import { hasAnswers, readAnswers } from '@/lib/profile'
import { requireInHub, requirePerson } from '@/lib/session'

/**
 * Apply, of the application to join the hub (Spec 7; P 11), and Save, of the same questions
 * for whoever is in the hub without their answers (Spec 8). The answers are the profile, so
 * what was filled in is saved either way: a form that comes back for what the browser could
 * not ask for (a tag to pick) has lost nothing, its box to commit included, which the address
 * it comes back to carries. Complete, with its box ticked, the application waits from here
 * on, and the admins are told after the response.
 */
export async function sendAnswers(formData: FormData): Promise<void> {
  const person = await requirePerson()
  // Whoever has applied, is invited or answered the onboarding of before v2 has no form here:
  // `/` leads them on.
  if (person.standing !== 'signed_up' && !inHub(person)) redirect('/')
  const answers = readAnswers(formData)
  await updateOwnProfile(person, answers)
  revalidatePath('/', 'layout')
  const committed = formData.get('commitment') === 'on'
  const back = committed ? '/apply?error=1&committed=1' : '/apply?error=1'
  if (!hasAnswers(answers)) redirect(back)
  if (inHub(person)) redirect('/')
  if (!committed || !(await applyToHub(person))) redirect(back)
  after(() => tellAdminsOfRequest('hub'))
  redirect('/apply')
}

/**
 * "Send request", of the box at the end of the trial month (Spec 9; P 14.4): the request to
 * become a member waits for the admins, who are told after the response.
 */
export async function requestMember(formData: FormData): Promise<void> {
  const person = await requireInHub()
  if (formData.get('commitment') === 'on' && (await requestMembership(person))) {
    after(() => tellAdminsOfRequest('member'))
  }
  revalidatePath('/', 'layout')
  redirect('/')
}
