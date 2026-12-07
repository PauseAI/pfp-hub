'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { enterByLink, findOpenLink } from '@/data/direct-links'
import { acceptInvitation } from '@/data/hub'
import { peerOf } from '@/lib/client-ip'
import { syncRolesLogged } from '@/lib/discord'
import { admitLinkSignup, joinByLink, readLinkSignup } from '@/lib/join'
import { sendBack } from '@/lib/kept'
import { directLinkPath, groupPath, pageAfterSignIn, thenAfterLink } from '@/lib/links'
import { requirePerson } from '@/lib/session'
import { oneLine } from '@/lib/text'

/**
 * "Join the volunteer hub", for whoever is invited (Spec 11): a trial member at once, and on
 * to the page they had asked for. Anybody else is led on by `/`.
 */
export async function joinAsInvited(formData: FormData): Promise<void> {
  const person = await requirePerson()
  const next = pageAfterSignIn(formData.get('next'))
  const joined = await acceptInvitation(person)
  revalidatePath('/', 'layout')
  redirect(joined ? next : '/')
}

/**
 * "Join the volunteer hub", on a direct link's page, signed in (Spec 8): a trial member at
 * once, a member of the project the link leads to (rule 49), and on to its page, or to the
 * profile's form where the page's `then` asks for it (lib/links.ts, `directLinkPath`). A link
 * that has ended lets nobody in: its page says so.
 */
export async function joinByDirectLink(formData: FormData): Promise<void> {
  const person = await requirePerson()
  const token = oneLine(formData.get('token'))
  const entered = await enterByLink(person, token)
  // In the hub, and in the link's project, from here on: their Discord roles begin.
  if (entered) after(() => syncRolesLogged(person.id))
  revalidatePath('/', 'layout')
  if (!entered) redirect(directLinkPath(token))
  redirect(thenAfterLink(formData.get('then')) ?? (entered.to ? groupPath(entered.to) : '/'))
}

/**
 * The form of a direct link's page, signed out (Spec 8): name, email, ZIP code. The answer is
 * the same for every address, "Check your inbox."; the signup and the email, a sign-in link
 * that carries the invitation, follow after the response (lib/join.ts). One that is refused
 * comes back as it was typed (lib/kept.ts).
 */
export async function signUpByDirectLink(formData: FormData): Promise<void> {
  const token = oneLine(formData.get('token'))
  const page = directLinkPath(token)
  const link = await findOpenLink(token)
  if (!link) redirect(page)
  if (!admitLinkSignup(peerOf(await headers()))) {
    return sendBack(null, formData, [], `${page}?error=rate-limited`)
  }
  const signup = readLinkSignup(formData)
  if (!signup) return sendBack(null, formData, [], `${page}?error=invalid`)
  after(() => joinByLink(link, page, signup))
  redirect(`${page}?sent=1`)
}
