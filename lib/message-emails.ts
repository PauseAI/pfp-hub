import {
  claimEmails,
  dueEmails,
  noteDueSoon,
  noteOverdue,
  readEmail,
  refuseEmail,
  settleEmail,
  takeEmail,
} from '@/data/messages'
import { getPerson } from '@/data/people'
import { createSignInToken } from '@/data/sign-in-links'
import { messageEmailSubject, MorningEmail, SoonEmail } from '@/emails/messages'
import { canSendEmail, EmailError, sendEmail } from './email'
import { stopLinks } from './email-links'
import { env } from './env'
import { withNext } from './links'
import { timeZoneOf } from './map'

// Messaging's one loop (the vault's project ",implement messaging in the hub", Spec 26), which
// instrumentation.ts runs every minute: it writes the hub's lines of a task past its day (M 11)
// and of one due the next day (`noteDueSoon`), claims the emails that are due (M 17.1, 17.2) and sends them, each once (M 17.4). Its state is
// in the database (data/messages.ts), so that a deploy, a restart, a process that stops between
// claiming an email and sending it and a second process lose and double nothing: a claim holds
// the person's mark in a transaction, and a try holds its email for a while and goes under an
// idempotency key that changes only after Resend refused it, so that a try whose answer was lost
// goes again under the same key, which Resend sends once. Without a key to send with, or without
// the address the emails come from (M 20; README, Environment), it claims none. Each step fails
// alone: a claim that fails is its person's (`claimEmails`), and what was claimed before is sent
// whatever becomes of this run's claims.

/** How often instrumentation.ts runs the loop. */
export const EVERY = 60_000

/** A sign-in link's lifetime in an email of messaging (M 18): 7 days. */
const LINK_LIFETIME = 7 * 24 * 60 * 60 * 1000

/** What a run of the loop did. */
export type Ran = { lines: number; claimed: number; sent: number; failed: number }

/**
 * One run of the loop at `now`: the lines of tasks past their day and due the next day, then the
 * emails that are due, claimed and sent. Each step that fails is logged and stops nothing after
 * it; no message's text goes into the log.
 */
export async function runMessaging(now = new Date()): Promise<Ran> {
  const ran: Ran = { lines: 0, claimed: 0, sent: 0, failed: 0 }
  ran.lines = await noteOverdue(now).catch((error: unknown) => {
    console.error('[messages] the lines of tasks past their day failed', error)
    return 0
  })
  ran.lines += await noteDueSoon(now).catch((error: unknown) => {
    console.error('[messages] the lines of tasks due the next day failed', error)
    return 0
  })
  const from = env.MESSAGE_EMAILS_FROM
  if (!from || !canSendEmail()) return ran
  ran.claimed = await claimEmails(now).catch((error: unknown) => {
    console.error('[messages] claiming the emails that are due failed', error)
    return 0
  })
  for (const id of await dueEmails(now)) {
    const sent = await deliver(id, `People for a Pause <${from}>`, now).catch((error: unknown) => {
      console.error('[messages] an email could not be sent', error)
      return false
    })
    if (sent) ran.sent += 1
    else ran.failed += 1
  }
  return ran
}

/**
 * Tries the email with this id once (M 17.3, 17.4): read as its reader as it leaves, with one
 * sign-in link behind all its buttons and the links that stop its conversations' emails without
 * signing in (M 18, 19). Whether it went (also before, under the same key).
 */
async function deliver(id: string, from: string, now: Date): Promise<boolean> {
  const taken = await takeEmail(id, now)
  if (!taken) return false
  const person = await getPerson(taken.userId)
  const content = person && (await readEmail(person, id))
  if (!person || !content) {
    await settleEmail(id, 'empty', now)
    return false
  }
  const token = await createSignInToken(person.id, LINK_LIFETIME)
  const signIn = `${env.BETTER_AUTH_URL}/sign-in/link?token=${token}`
  const { settings, unsubscribe } = await stopLinks({
    person: person.id,
    lines: content.conversations.map(({ id: conversation, lines }) => [conversation, lines]),
  })
  const props = {
    content,
    now,
    // M 15: an email's hour is that of the reader's ZIP code's state, Eastern where that says nothing.
    zone: person.state ? timeZoneOf(person.state) : 'America/New_York',
    link: (page: string) => withNext(signIn, page),
    settings,
  }
  try {
    await sendEmail({
      kind: 'messaging',
      to: person.email,
      from,
      subject: messageEmailSubject(content),
      body: content.kind === 'soon' ? SoonEmail(props) : MorningEmail(props),
      idempotencyKey: taken.key,
      headers: {
        'List-Unsubscribe': `<${unsubscribe}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    })
  } catch (error) {
    const outcome = error instanceof EmailError ? error.outcome : 'unknown'
    if (outcome === 'sent') {
      await settleEmail(id, 'sent', now)
      return true
    }
    // Refused: tried again later under a new key. Otherwise it may have gone: the next try, once
    // this one's hold is over, goes under the same key.
    if (outcome === 'refused') await refuseEmail(id, now)
    console.error(
      `[messages] an email was not sent (${outcome}):`,
      error instanceof Error ? error.message : error,
    )
    return false
  }
  await settleEmail(id, 'sent', now)
  return true
}
