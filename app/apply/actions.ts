'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { signAgreement } from '@/data/agreement'
import { applyToHub, requestMembership } from '@/data/hub'
import { updateOwnProfile } from '@/data/profiles'
import { inHub } from '@/data/rules'
import { readSignature } from '@/lib/agreement'
import { tellAdminsOfRequest } from '@/lib/hub'
import { keep, sendBack } from '@/lib/kept'
import { hasAnswers, hasProfile, readAnswers, readApplication } from '@/lib/profile'
import { requireInHub, requirePerson } from '@/lib/session'

/**
 * Apply, of the application to join the hub (Spec 7; P 11), and Save, of the same questions
 * but those on events and how they heard about us, for whoever is in the hub without their
 * answers (Spec 8; `hasProfile`). The answers are the profile, so what was filled in is saved
 * either way: a form that comes back for what the browser could not ask for (a tag to pick,
 * the line below "Other") has lost nothing, its box to commit included, which the address it
 * comes back to carries.
 * Complete, with its box ticked and the volunteer agreement signed (rule 66), the application
 * waits from here on, and the admins are told after the response.
 */
export async function sendAnswers(formData: FormData): Promise<void> {
  const person = await requirePerson()
  // Whoever has applied or is invited has no form here: `/` leads them on.
  if (person.standing !== 'signed_up' && !inHub(person)) redirect('/')
  const answers = readAnswers(formData)
  const inside = inHub(person)
  // Whoever is in the hub is not asked about our events or how they heard about us: what they
  // said of them stays.
  const {
    beenToEvent: _event,
    whichEvent: _which,
    heardFrom: _heard,
    heardFromOther: _where,
    ...profile
  } = answers
  await updateOwnProfile(person, inside ? profile : answers)
  revalidatePath('/', 'layout')
  const committed = formData.get('commitment') === 'on'
  const back = committed ? '/apply?error=1&committed=1' : '/apply?error=1'
  if (inside) redirect(hasProfile(answers) ? '/' : back)
  // The volunteer agreement's fields come back with the form too, as they were sent
  // (lib/kept.ts): the name typed as a signature goes into no address. Signed with the
  // application, the agreement asks nothing more once the applicant is in (rule 66).
  const again = (said = '') => `${back}${said}&kept=${keep(person, formData, [])}`
  if (!hasAnswers(answers)) redirect(again())
  const signature = readSignature(formData)
  if (!signature) redirect(again('&unsigned=1'))
  if (!committed || !(await signAgreement(person, signature)) || !(await applyToHub(person))) {
    redirect(again())
  }
  after(() => tellAdminsOfRequest('hub'))
  redirect('/apply')
}

/**
 * "Update profile", of the application as whoever is in the hub with their answers, and every
 * admin, finds it at `/apply` (Simon, 2026-12-01, in the vault's item "add how did you hear
 * about us after signup": the day before, nothing was sent from it): every answer it shows is
 * saved, how they heard about us and whether they have been to our events too, which the form
 * of one's profile does not ask, and the page that follows is their profile, as after that
 * form. Saved only whole: one that lacks an answer comes back as it was sent, with why
 * (lib/kept.ts), and nothing of it is saved.
 */
export async function updateAnswers(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const why: string[] = []
  const answers = readApplication(formData, why)
  if (!answers) return sendBack(person, formData, why)
  await updateOwnProfile(person, answers)
  revalidatePath('/', 'layout')
  redirect('/me')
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
