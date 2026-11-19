import type { RequestDecision } from '@/data/hub'
import {
  HubAcceptedEmail,
  hubAcceptedSubject,
  HubRejectedEmail,
  hubRejectedSubject,
  MemberAcceptedEmail,
  memberAcceptedSubject,
  MemberDeclinedEmail,
  memberDeclinedSubject,
  NEW_REQUEST,
  NewRequestEmail,
} from '@/emails/hub'
import { tellAdmins } from './admin-alarm'
import { sendEmail } from './email'
import { env } from './env'
import { greetingNameOf } from './format'
import { createSignInUrl, LINK_LIFETIME } from './sign-in'

// The emails of the way into the hub (the project ",create hub v2", Spec 7, 9, 19): what
// follows an application to the hub, a request to become a member, and a decision on either.
// The actions send them after the response (`after()`): an email that fails is logged and
// changes nothing that was saved.

/** Emails to the admins about one kind of request, hub-wide, in a day: a flood is read in the hub. */
const REQUEST_MAILS_PER_DAY = 50

/**
 * Tells every admin that an application to the hub, or a request to become a member, came in
 * (Spec 19): each new one, up to `REQUEST_MAILS_PER_DAY` a day of each kind.
 */
export async function tellAdminsOfRequest(kind: keyof typeof NEW_REQUEST): Promise<void> {
  await tellAdmins(
    `request-${kind}`,
    NEW_REQUEST[kind].subject,
    async () => NewRequestEmail({ kind, url: `${env.BETTER_AUTH_URL}/applications` }),
    '[hub] the admins could not be told of a request',
    { limit: REQUEST_MAILS_PER_DAY, windowMs: 24 * 60 * 60 * 1000 },
  )
}

/**
 * Tells the person what was decided (Spec 7, 9): accepted into the hub, with a link that
 * signs them in as the welcome email's does; rejected, that they may apply again; and the
 * answer to their request to become a member.
 */
export async function tellOfDecision({ kind, status, person }: RequestDecision): Promise<void> {
  const hub = env.BETTER_AUTH_URL
  try {
    if (kind === 'hub' && status === 'accepted') {
      const url = await createSignInUrl(person.id, LINK_LIFETIME.welcome)
      const body = HubAcceptedEmail({ url, name: greetingNameOf(person.name) })
      await sendEmail({ to: person.email, subject: hubAcceptedSubject, body })
    } else if (kind === 'hub') {
      const body = HubRejectedEmail({ url: `${hub}/apply` })
      await sendEmail({ to: person.email, subject: hubRejectedSubject, body })
    } else if (status === 'accepted') {
      const body = MemberAcceptedEmail({ url: hub })
      await sendEmail({ to: person.email, subject: memberAcceptedSubject, body })
    } else {
      const body = MemberDeclinedEmail({ url: hub })
      await sendEmail({ to: person.email, subject: memberDeclinedSubject, body })
    }
  } catch (error) {
    console.error(`[hub] the email about a ${kind} request could not be sent`, error)
  }
}
