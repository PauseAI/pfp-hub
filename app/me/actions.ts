'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { updateOwnProfile } from '@/data/profiles'
import { readProfile } from '@/lib/profile'
import { requireOnboarded } from '@/lib/session'

/** The form of your profile (Spec 17): your name, ZIP code, answers to the onboarding and hours. */
export async function saveProfile(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const profile = readProfile(formData)
  if (!profile) redirect('/me/edit?error=1')
  await updateOwnProfile(person, profile)
  revalidatePath('/', 'layout')
  redirect('/me')
}
