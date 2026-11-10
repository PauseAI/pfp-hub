'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import { auth } from '@/lib/auth'
import { callerOf } from '@/lib/client-ip'
import { sessionHeaders } from '@/lib/session'
import { admitSignInRequest, deliverSignInLink } from '@/lib/sign-in'

/** The sign-in page's form: answers at once, and mails the link after the response. */
export async function requestLink(formData: FormData): Promise<void> {
  const { peer } = callerOf(await headers())
  const { answer, deliverTo } = admitSignInRequest(String(formData.get('email') ?? ''), peer)
  if (deliverTo) after(() => deliverSignInLink(deliverTo))
  redirect(answer === 'sent' ? '/sign-in?sent=1' : `/sign-in?error=${answer}`)
}

/** The button on a link's landing page: uses the link up and opens the session. */
export async function redeemLink(formData: FormData): Promise<void> {
  const token = String(formData.get('token') ?? '')
  const { signedIn } = await auth().api.redeemSignInLink({
    body: { token },
    headers: await sessionHeaders(),
  })
  // Not signed in: the landing page says why and offers a fresh link.
  redirect(signedIn ? '/' : `/sign-in/link?token=${encodeURIComponent(token)}`)
}

export async function signOut(): Promise<void> {
  await auth().api.signOut({ headers: await sessionHeaders() })
  redirect('/sign-in')
}
