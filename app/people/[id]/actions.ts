'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { takeOut } from '@/data/hub'
import { syncRolesLogged } from '@/lib/discord'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * "Take out of the hub", on a person's profile, for admins (the project ",create hub v2",
 * Spec 10; rule 27): their memberships end, and with them their Discord roles, after the
 * response; they are signed up again, and nobody is emailed.
 */
export async function takeOutOfHub(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const userId = oneLine(formData.get('person'))
  const out = await takeOut(person, userId)
  if (out) after(() => syncRolesLogged(userId))
  revalidatePath('/', 'layout')
  redirect(out ? `/people/${encodeURIComponent(userId)}?out=1` : '/')
}
