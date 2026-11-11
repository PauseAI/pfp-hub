import { listAdminEmails } from '@/data/people'
import { claimWelcome, listUnwelcomed, releaseWelcome, WELCOME_CAP_PER_HOUR } from '@/data/welcome'
import {
  CapReachedEmail,
  capReachedSubject,
  WELCOME_FROM,
  WelcomeEmail,
  welcomeSubject,
} from '@/emails/welcome'
import { sendEmail } from './email'
import { greetingNameOf } from './format'
import { allow } from './rate-limit'
import { createSignInUrl, LINK_LIFETIME } from './sign-in'

/**
 * Sends the welcome email (Spec 5) to the person with this address, if they are to get it
 * (`claimWelcome`): 'sent', 'skipped', or 'capped' (the hour's cap is reached; the person is
 * left to welcome later, and the admins hear of it). Throws if it could not be sent; the
 * person is then left to welcome again. `email` is lower-cased.
 */
export async function sendWelcome(email: string): Promise<'sent' | 'skipped' | 'capped'> {
  const person = await claimWelcome(email)
  if (!person) return 'skipped'
  if (person === 'capped') {
    await tellAdminsOfTheCap()
    return 'capped'
  }
  try {
    const url = await createSignInUrl(person.id, LINK_LIFETIME.welcome)
    await sendEmail({
      from: WELCOME_FROM,
      to: person.email,
      subject: welcomeSubject,
      body: WelcomeEmail({ url, name: greetingNameOf(person.name) }),
      // A retry within a day after an answer that got lost is not sent twice.
      idempotencyKey: `welcome/${person.id}`,
    })
    return 'sent'
  } catch (error) {
    await releaseWelcome(person.id)
    throw error
  }
}

const ONCE_A_DAY = { limit: 1, windowMs: 24 * 60 * 60 * 1000 }

/**
 * Emails every admin that the cap of welcome emails is reached, the first time in a day that
 * it is (counted in this process, like the limits: lib/rate-limit.ts). Signups in honest
 * numbers never reach it, so somebody should look. It fails nothing: a mail that cannot be
 * sent is logged.
 */
async function tellAdminsOfTheCap(): Promise<void> {
  if (!allow('welcome-cap', 'admins', ONCE_A_DAY)) return
  try {
    const waiting = (await listUnwelcomed()).length
    console.warn(`[welcome] the hourly cap is reached, ${waiting} to welcome: telling the admins`)
    const mails = (await listAdminEmails()).map((to) =>
      sendEmail({
        to,
        subject: capReachedSubject,
        body: CapReachedEmail({ cap: WELCOME_CAP_PER_HOUR, waiting }),
      }),
    )
    for (const mail of await Promise.allSettled(mails)) {
      if (mail.status === 'rejected') throw mail.reason
    }
  } catch (error) {
    console.error('[welcome] the admins could not be told of the cap', error)
  }
}

// Resend allowed 10 requests a second per team (measured 2026-11-11), sign-in mails included:
// this leaves almost all of it to them.
const PAUSE_MS = 1200
// This many failures in a row stop a run: something is wrong beyond one address.
const MAX_FAILURES_IN_A_ROW = 5

/**
 * Welcomes everyone who signed up and has not had the mail, oldest signup first, until the
 * hour's cap is reached: the launch's run (`npm run welcome-everyone`) and, while HUB_LIVE,
 * the hourly catch-up (instrumentation.ts) of signups over the cap and of failed sends.
 * Whoever failed before comes last (`listUnwelcomed`): addresses that fail every time stop
 * a run at its end, after everybody else has had the mail.
 * `only` limits it to these addresses, `max` to that many mails.
 */
export async function welcomeEveryone({
  only,
  max = Infinity,
  pauseMs = PAUSE_MS,
}: { only?: string[]; max?: number; pauseMs?: number } = {}) {
  const all = await listUnwelcomed()
  const emails = only ? all.filter((email) => only.includes(email)) : all
  const counts = { sent: 0, skipped: 0, failed: 0, capped: false }
  let failuresInARow = 0
  for (const email of emails) {
    if (counts.sent >= max) break
    try {
      const outcome = await sendWelcome(email)
      if (outcome === 'capped') {
        counts.capped = true
        break
      }
      counts[outcome]++
      failuresInARow = 0
    } catch (error) {
      counts.failed++
      failuresInARow++
      console.error(`[welcome] failed: ${email}`, error instanceof Error ? error.message : error)
      if (failuresInARow >= MAX_FAILURES_IN_A_ROW) {
        console.error(`[welcome] ${MAX_FAILURES_IN_A_ROW} failures in a row: stopped.`)
        break
      }
    }
    await new Promise((resolve) => setTimeout(resolve, pauseMs))
  }
  return counts
}
