'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { updateOwnProfile } from '@/data/profiles'
import { readOnboarding } from '@/lib/profile'
import { requirePerson } from '@/lib/session'

/** The onboarding screen's form (Spec 6): both answers go to the profile, then the hub opens. */
export async function saveOnboarding(formData: FormData): Promise<void> {
  const person = await requirePerson()
  const answers = readOnboarding(formData)
  if (!answers) redirect('/welcome?error=1')
  await updateOwnProfile(person, answers)
  revalidatePath('/', 'layout')
  redirect('/')
}
