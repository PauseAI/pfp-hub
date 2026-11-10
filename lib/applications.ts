import type { Application, Decision } from '@/data/memberships'
import type { GroupKind } from '@/generated/prisma/client'
import {
  AcceptedEmail,
  acceptedSubject,
  NewApplicationEmail,
  newApplicationSubject,
  RejectedEmail,
  rejectedSubject,
  VacancyReplyEmail,
  vacancyReplySubject,
} from '@/emails/applications'
import { sendEmail } from './email'
import { env } from './env'
import { firstNameOf } from './format'
import { groupPath, managePath } from './links'
import { lines } from './text'

// Applying and its review (Spec 14, 16, 18): what an apply form may hold, and the emails that
// follow an application and a decision. The actions send them after the response (`after()`):
// an email that fails is logged and changes nothing that was saved.

/** What an application may be long: far above any real one. */
export const APPLICATION_MAX = 5_000

/**
 * The apply form (Spec 14): its text, plain like everything people write about themselves;
 * for a stream also the ticked commitment. Null unless both are there.
 */
export function readApplication(kind: GroupKind, form: FormData): string | null {
  const text = lines(form.get('text'))
  if (!text || Array.from(text).length > APPLICATION_MAX) return null
  if (kind === 'stream' && form.get('commit') !== 'on') return null
  return text
}

async function send(what: string, email: Parameters<typeof sendEmail>[0]): Promise<void> {
  try {
    await sendEmail(email)
  } catch (error) {
    console.error(`[applications] the ${what} email could not be sent`, error)
  }
}

/** Tells the group's lead, or the admins where it has none, that an application came in. */
export async function notifyReviewers({ group, reviewers }: Application): Promise<void> {
  const url = `${env.BETTER_AUTH_URL}${managePath(group)}#applications`
  for (const to of reviewers) {
    await send('new-application', {
      to,
      subject: newApplicationSubject(group.name),
      body: NewApplicationEmail({ group: group.name, url }),
    })
  }
}

/**
 * Tells the applicant what was decided: accepted into a stream or a local group, the way to
 * it; accepted for a vacancy, the call (Spec 16), replies to the admin who accepted; rejected,
 * that they can apply again.
 */
export async function notifyApplicant({ status, group, applicant, decider }: Decision) {
  const to = applicant.email
  const url = `${env.BETTER_AUTH_URL}${groupPath(group)}`
  if (status === 'rejected') {
    const vacancy = group.kind === 'vacancy'
    await send('rejection', {
      to,
      subject: rejectedSubject(group.name),
      body: RejectedEmail({ group: group.name, url: env.BETTER_AUTH_URL, vacancy }),
    })
  } else if (group.kind === 'vacancy') {
    await send('vacancy-reply', {
      to,
      replyTo: decider.email,
      subject: vacancyReplySubject(group.name),
      body: VacancyReplyEmail({
        group: group.name,
        decider: firstNameOf(decider.name) || 'The core team',
      }),
    })
  } else {
    await send('acceptance', {
      to,
      subject: acceptedSubject(group.name),
      body: AcceptedEmail({ group: group.name, url }),
    })
  }
}
