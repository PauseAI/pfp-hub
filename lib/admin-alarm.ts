import type { ReactElement } from 'react'
import { listAdminEmails } from '@/data/people'
import { sendEmail } from './email'
import { allow } from './rate-limit'

const ONCE_A_DAY = { limit: 1, windowMs: 24 * 60 * 60 * 1000 }

/**
 * Emails every admin about `what` (one alarm: the cap of welcome emails, the website's
 * signature), the first time in a day that it is raised. The day is counted in this process,
 * like the limits (lib/rate-limit.ts), so a deploy may bring a second email. `body` is made
 * only when the email goes out. It fails nothing: an email that cannot be sent is logged as
 * `failure`.
 */
export async function tellAdmins(
  what: string,
  subject: string,
  body: () => Promise<ReactElement>,
  failure: string,
): Promise<void> {
  if (!allow('admin-alarm', what, ONCE_A_DAY)) return
  try {
    const email = await body()
    const mails = (await listAdminEmails()).map((to) => sendEmail({ to, subject, body: email }))
    for (const mail of await Promise.allSettled(mails)) {
      if (mail.status === 'rejected') throw mail.reason
    }
  } catch (error) {
    console.error(failure, error)
  }
}
