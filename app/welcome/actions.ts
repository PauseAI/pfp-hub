'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { updateOwnProfile } from '@/data/profiles'
import { pageAfterSignIn, withNext } from '@/lib/links'
import { readOnboarding } from '@/lib/profile'
import { requirePerson } from '@/lib/session'

/**
 * The onboarding screen's form (Spec 6): both answers go to the profile, then the hub opens,
 * at the page that was asked for (`next`) or at the main page.
 */
export async function saveOnboarding(formData: FormData): Promise<void> {
  const person = await requirePerson()
  const next = pageAfterSignIn(formData.get('next'))
  const answers = readOnboarding(formData)
  if (!answers) redirect(withNext('/welcome?error=1', next))
  await updateOwnProfile(person, answers)
  revalidatePath('/', 'layout')
  redirect(next)
}
