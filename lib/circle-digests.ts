import {
  claimDigests,
  dueDigests,
  readDigest,
  refuseDigest,
  settleDigest,
  takeDigest,
  type DigestKey,
} from '@/data/circle-digests'
import { getPerson } from '@/data/people'
import { CirclesEmail, circlesSubject } from '@/emails/circles'
import { canSendEmail, EmailError, sendEmail } from './email'
import { stopLinks } from './email-links'
import { env } from './env'
import { emailName, greetingNameOf } from './format'
import { groupPath } from './links'
import { oneLine } from './text'

// The loop of the email of new local circles near its reader (rule 69 of data/rules.ts; the
// vault's item "send a weekly email of new local circles near each member"), which
// instrumentation.ts runs every minute: it claims the emails that are due and sends them, each
// once, as messaging's loop does (lib/message-emails.ts), its state in the database
// (data/circle-digests.ts). They come from the address of messaging's emails, on the mail
// subdomain kept for what the hub sends to many (README, Environment): without it, or without a
// key to send with, it claims none. Its links are the pages themselves, as the email of a team's
// new project has them (lib/hub.ts): no sign-in link, which an email that people pass on would
// hand to whoever they pass it to.

/** How often instrumentation.ts runs the loop. */
export const EVERY = 60_000

/** What a run of the loop did: emails claimed, sent, that had nothing left to list, and failed. */
export type Ran = { claimed: number; sent: number; empty: number; failed: number }

/** One run of the loop at `now`. Each step that fails is logged and stops nothing after it. */
export async function runDigests(now = new Date()): Promise<Ran> {
  const ran: Ran = { claimed: 0, sent: 0, empty: 0, failed: 0 }
  const address = env.MESSAGE_EMAILS_FROM
  if (!address || !canSendEmail()) return ran
  ran.claimed = await claimDigests(now).catch((error: unknown) => {
    console.error('[circles] claiming the emails that are due failed', error)
    return 0
  })
  for (const key of await dueDigests(now)) {
    const outcome = await deliver(key, `People for a Pause <${address}>`, now).catch(
      (error: unknown) => {
        console.error('[circles] an email could not be sent', error)
        return 'failed' as const
      },
    )
    if (outcome) ran[outcome] += 1
  }
  return ran
}

/**
 * Tries the email once, read as its reader as it leaves (`readDigest`), with the link that changes
 * how often it comes without signing in and its one click. What became of it; null where another
 * process holds it, or it was given up.
 */
async function deliver(
  key: DigestKey,
  from: string,
  now: Date,
): Promise<'sent' | 'empty' | 'failed' | null> {
  const taken = await takeDigest(key, now)
  if (!taken) return null
  const person = await getPerson(key.userId)
  const circles = person && (await readDigest(person, taken.since, taken.until))
  if (!person || !circles || circles.length === 0) {
    await settleDigest(key, 'empty', now)
    return 'empty'
  }
  const { settings, unsubscribe } = await stopLinks({ person: person.id, lines: [], circles: true })
  const listed = circles.map(({ name, slug, miles, starter, others }) => ({
    name: emailName(name),
    miles,
    starter: starter && emailName(starter),
    others,
    url: `${env.BETTER_AUTH_URL}${groupPath({ kind: 'local_community', slug })}`,
  }))
  try {
    await sendEmail({
      kind: 'circles',
      to: person.email,
      from,
      subject: circlesSubject(listed),
      body: CirclesEmail({
        circles: listed,
        name: greetingNameOf(person.name),
        settings,
      }),
      idempotencyKey: taken.key,
      headers: {
        'List-Unsubscribe': `<${unsubscribe}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    })
  } catch (error) {
    const outcome = error instanceof EmailError ? error.outcome : 'unknown'
    if (outcome === 'sent') {
      await settleDigest(key, 'sent', now)
      return 'sent'
    }
    // Refused: tried again later under a new key. Otherwise it may have gone: the next try, once
    // this one's hold is over, goes under the same key.
    if (outcome === 'refused') await refuseDigest(key, now)
    console.error(
      `[circles] an email was not sent (${outcome}):`,
      error instanceof Error ? error.message : error,
    )
    return 'failed'
  }
  await settleDigest(key, 'sent', now)
  return 'sent'
}

/**
 * What a form of email settings changed of the email of new local circles near its reader (rule
 * 69): the choice of its select `circles`, `on` or `never`, where it is one and not what the
 * select showed (`was:circles`).
 */
export function circlesChangeOf(formData: FormData): boolean | null {
  const value = oneLine(formData.get('circles'))
  if (value === oneLine(formData.get('was:circles'))) return null
  return value === 'on' ? true : value === 'never' ? false : null
}
