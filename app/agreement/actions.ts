'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { signAgreement } from '@/data/agreement'
import { readSignature, UNSIGNED } from '@/lib/agreement'
import { sendBack } from '@/lib/kept'
import { pageAfterSignIn } from '@/lib/links'
import { requirePerson } from '@/lib/session'

/**
 * "Sign and continue", on the agreement's page (rule 66): the person signs its current version,
 * as the full name they typed, and goes on to the page they had asked for. Without both boxes
 * ticked and a name it comes back as it was sent (lib/kept.ts), and nothing is signed.
 */
export async function sign(formData: FormData): Promise<void> {
  const person = await requirePerson()
  const name = readSignature(formData)
  if (!name) return sendBack(person, formData, [UNSIGNED])
  await signAgreement(person, name)
  revalidatePath('/', 'layout')
  redirect(pageAfterSignIn(formData.get('next')))
}
