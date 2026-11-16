import { findPersonByEmail } from '@/data/people'
import { createSignInToken } from '@/data/sign-in-links'
import { SignInEmail, signedUpAgainSubject, signInSubject } from '@/emails/sign-in'
import { sendEmail } from './email'
import { inboxOf, normalizeEmail } from './email-address'
import { env } from './env'
import { withNext } from './links'
import { allow } from './rate-limit'

const HOUR = 60 * 60 * 1000

/**
 * How long a link works (Spec 5): one asked for on the sign-in page or by signing up again,
 * and the welcome email's.
 */
export const LINK_LIFETIME = { signIn: HOUR, welcome: 14 * 24 * HOUR }

const PER_PEER = { limit: 30, windowMs: 10 * 60 * 1000 }
// Mails to one inbox, whichever "+tag" of its address is asked for.
const PER_INBOX = { limit: 5, windowMs: HOUR }

/**
 * A fresh link that signs this person in: once, on its landing page's button, which leads on
 * to `next` where that is a page of the hub (`pageAfterSignIn`), and to the main page otherwise.
 */
export async function createSignInUrl(
  userId: string,
  lifetimeMs: number,
  next?: string,
): Promise<string> {
  const token = await createSignInToken(userId, lifetimeMs)
  return withNext(`${env.BETTER_AUTH_URL}/sign-in/link?token=${token}`, next)
}

export type SignInRequest = {
  /** What the sign-in page answers. */
  answer: 'sent' | 'invalid' | 'rate-limited'
  /** The address to hand to `deliverSignInLink`, if any. */
  deliverTo: string | null
}

/**
 * Someone asks the sign-in page for a link. The answer depends on the caller and the form of
 * the address only, never on whether the address belongs to anyone: an unknown address, and
 * one that has had its share of links, are told "sent" like any other.
 */
export function admitSignInRequest(rawEmail: string, peer: string): SignInRequest {
  if (!allow('sign-in:peer', peer, PER_PEER)) return { answer: 'rate-limited', deliverTo: null }
  const email = normalizeEmail(rawEmail)
  return email ? { answer: 'sent', deliverTo: email } : { answer: 'invalid', deliverTo: null }
}

/**
 * Emails a sign-in link if the address belongs to someone and its inbox has not had its share.
 * Runs after the response has gone out, so that neither its duration nor its failure tells
 * the caller anything. Only mails that go out count against an inbox: asking for addresses
 * nobody has cannot use up somebody's share. `next` is the page the link leads on to;
 * `signedUpAgain` words the email for an address signed up again on the website (lib/join.ts).
 */
export async function deliverSignInLink(
  email: string,
  { next, signedUpAgain = false }: { next?: string; signedUpAgain?: boolean } = {},
): Promise<void> {
  try {
    const person = await findPersonByEmail(email)
    if (!person || !allow('sign-in:inbox', inboxOf(email), PER_INBOX)) return
    const url = await createSignInUrl(person.id, LINK_LIFETIME.signIn, next)
    await sendEmail({
      to: person.email,
      subject: signedUpAgain ? signedUpAgainSubject : signInSubject,
      body: SignInEmail({ url, signedUpAgain }),
    })
  } catch (error) {
    console.error('[sign-in] the link could not be sent', error)
  }
}
