import { notFound, redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { findPersonByEmail } from '@/data/people'
import { createSignInToken } from '@/data/sign-in-links'
import { auth } from '@/lib/auth'
import { pageAfterSignIn } from '@/lib/links'
import { localSignInAs } from '@/lib/local-sign-in'
import { sessionHeaders } from '@/lib/session'
import { LINK_LIFETIME } from '@/lib/sign-in'

// `npm run local` only (lib/local-sign-in.ts): a sign-in link made for the seeded person it
// names and its button pressed at once, then on to the page that was asked for. Elsewhere 404.
export async function GET(request: NextRequest): Promise<never> {
  const email = localSignInAs()
  if (!email) notFound()
  const person = await findPersonByEmail(email)
  if (!person) throw new Error(`LOCAL_SIGN_IN_AS: nobody in the database has ${email}`)
  const token = await createSignInToken(person.id, LINK_LIFETIME.signIn)
  await auth().api.redeemSignInLink({ body: { token }, headers: await sessionHeaders() })
  redirect(pageAfterSignIn(request.nextUrl.searchParams.get('next')))
}
