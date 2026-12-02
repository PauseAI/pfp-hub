import type { ReactElement } from 'react'
import { listAdminEmails } from '@/data/people'
import { sendEmail } from './email'
import { allow, type Limit } from './rate-limit'

const ONCE_A_DAY = { limit: 1, windowMs: 24 * 60 * 60 * 1000 }

/**
 * Emails every admin about `what` (one alarm: the cap of welcome emails, the website's
 * signature, feedback that came in), or whom `to` names in their place (what waits for the
 * core team goes to its reviewers: lib/hub.ts), the first time in a day that it is raised, or
 * as often as `limit` lets it. The day is counted in this process,
 * like the limits (lib/rate-limit.ts), so a deploy may bring a second email. `body` is made
 * only when the email goes out. It fails nothing: an email that cannot be sent is logged as
 * `failure`.
 */
export async function tellAdmins(
  what: string,
  subject: string,
  body: () => Promise<ReactElement>,
  failure: string,
  limit: Limit = ONCE_A_DAY,
  to: () => Promise<string[]> = listAdminEmails,
): Promise<void> {
  if (!allow('admin-alarm', what, limit)) return
  try {
    const email = await body()
    const mails = (await to()).map((one) =>
      sendEmail({ kind: 'to-admins', to: one, subject, body: email }),
    )
    for (const mail of await Promise.allSettled(mails)) {
      if (mail.status === 'rejected') throw mail.reason
    }
  } catch (error) {
    console.error(failure, error)
  }
}
