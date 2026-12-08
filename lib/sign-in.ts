import { invitationOf } from '@/data/direct-links'
import { findPersonByEmail } from '@/data/people'
import { createSignInToken } from '@/data/sign-in-links'
import {
  invitationSubject,
  SignInEmail,
  signedUpAgainSubject,
  signInSubject,
} from '@/emails/sign-in'
import { WelcomeEmail, welcomeSubject } from '@/emails/welcome'
import { sendEmail } from './email'
import { inboxOf, normalizeEmail } from './email-address'
import { env } from './env'
import { greetingNameOf } from './format'
import { directLinkPath, leadsToDeletion, withNext } from './links'
import { allow } from './rate-limit'

const HOUR = 60 * 60 * 1000

const DAYS_14 = 14 * 24 * HOUR

/**
 * How long a link works (Spec 5): 14 days, one asked for on the sign-in page or by signing up
 * again as well as the welcome email's, which is also that of the acceptance email and of a link
 * that carries a direct link's invitation (the project ",create hub v2", Spec 7, 8).
 */
export const LINK_LIFETIME = { signIn: DAYS_14, welcome: DAYS_14 }

const PER_PEER = { limit: 30, windowMs: 10 * 60 * 1000 }
// Mails to one inbox, whichever "+tag" of its address is asked for.
const PER_INBOX = { limit: 5, windowMs: HOUR }

/**
 * A fresh link that signs this person in: once, with the button on its landing page, Sign in
 * or the application's Apply (app/sign-in/link). Sign in leads on to `next` where that is a
 * page of the hub (`pageAfterSignIn`), and to the main page otherwise.
 * `directLinkId`: it carries that direct link's invitation, and lets into the hub (Spec 8).
 */
export async function createSignInUrl(
  userId: string,
  lifetimeMs: number,
  next?: string,
  directLinkId?: string,
): Promise<string> {
  const token = await createSignInToken(userId, lifetimeMs, directLinkId)
  return withNext(`${env.BETTER_AUTH_URL}/sign-in/link?token=${token}`, next)
}

/**
 * Rule 25: a fresh link for whoever's account carries a direct link's invitation that lets them
 * in now (`invitationOf`): it carries the invitation, as one asked for on the link's own page
 * does, works as long, and leads on through that page to their profile's form, which the
 * welcome email worded for them names (emails/welcome.tsx, `invited`). Null, making none, for
 * anybody else.
 */
export async function invitationUrl(userId: string): Promise<string | null> {
  const invitation = await invitationOf(userId)
  if (!invitation) return null
  const next = directLinkPath(invitation.token, 'profile')
  return createSignInUrl(userId, LINK_LIFETIME.welcome, next, invitation.id)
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
 * `directLinkId`: the link carries that direct link's invitation (lib/join.ts, `joinByLink`),
 * is worded for it, and works as long as the welcome email's. Without it, an account that
 * carries an invitation that lets them in gets the welcome email worded for it, whose link
 * carries the invitation, whatever page was asked for (`invitationUrl`, rule 25), but their
 * account's deletion (`leadsToDeletion`): that link is the plain one, as anybody's who has
 * signed up, so that nobody is let into the hub, where the volunteers see them, on the way to
 * deleting their account.
 */
export async function deliverSignInLink(
  email: string,
  {
    next,
    signedUpAgain = false,
    directLinkId,
  }: { next?: string; signedUpAgain?: boolean; directLinkId?: string } = {},
): Promise<void> {
  try {
    const person = await findPersonByEmail(email)
    if (!person || !allow('sign-in:inbox', inboxOf(email), PER_INBOX)) return
    const invited = directLinkId || leadsToDeletion(next) ? null : await invitationUrl(person.id)
    if (invited) {
      await sendEmail({
        kind: 'sign-in',
        to: person.email,
        subject: welcomeSubject,
        body: WelcomeEmail({ url: invited, name: greetingNameOf(person.name), invited: true }),
      })
      return
    }
    const lifetime = directLinkId ? LINK_LIFETIME.welcome : LINK_LIFETIME.signIn
    const url = await createSignInUrl(person.id, lifetime, next, directLinkId)
    const as = directLinkId ? 'invited' : signedUpAgain ? 'signedUpAgain' : 'signIn'
    const subjects = {
      invited: invitationSubject,
      signedUpAgain: signedUpAgainSubject,
      signIn: signInSubject,
    }
    await sendEmail({
      kind: 'sign-in',
      to: person.email,
      subject: subjects[as],
      body: SignInEmail({ url, as }),
    })
  } catch (error) {
    console.error('[sign-in] the link could not be sent', error)
  }
}
