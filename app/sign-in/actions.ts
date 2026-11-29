'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { auth } from '@/lib/auth'
import { peerOf } from '@/lib/client-ip'
import { sendBack } from '@/lib/kept'
import { pageAfterSignIn, withNext } from '@/lib/links'
import { sessionHeaders } from '@/lib/session'
import { admitSignInRequest, deliverSignInLink } from '@/lib/sign-in'

// Both forms carry `next`, the page their visitor asked for before signing in: the emailed
// link takes it along, and its button leads there (`pageAfterSignIn`: a page of the hub, or
// the main page).

/**
 * The sign-in page's form: answers at once, and mails the link after the response. One that
 * is refused comes back with the address as it was typed (lib/kept.ts).
 */
export async function requestLink(formData: FormData): Promise<void> {
  const peer = peerOf(await headers())
  const next = pageAfterSignIn(formData.get('next'))
  const { answer, deliverTo } = admitSignInRequest(String(formData.get('email') ?? ''), peer)
  if (deliverTo) after(() => deliverSignInLink(deliverTo, { next }))
  if (answer !== 'sent') {
    return sendBack(null, formData, [], withNext(`/sign-in?error=${answer}`, next))
  }
  redirect('/sign-in?sent=1')
}

/** The button on a link's landing page: uses the link up and opens the session. */
export async function redeemLink(formData: FormData): Promise<void> {
  const token = String(formData.get('token') ?? '')
  const next = pageAfterSignIn(formData.get('next'))
  const { signedIn } = await auth().api.redeemSignInLink({
    body: { token },
    headers: await sessionHeaders(),
  })
  // Not signed in: the landing page says why and offers a fresh link.
  redirect(signedIn ? next : withNext(`/sign-in/link?token=${encodeURIComponent(token)}`, next))
}

export async function signOut(): Promise<void> {
  await auth().api.signOut({ headers: await sessionHeaders() })
  redirect('/sign-in')
}
