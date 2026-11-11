import { inboxOf } from '@/lib/email-address'
import { prisma } from './prisma'

// Who gets the welcome email (Spec 5): everyone who signed up, once, one mail per inbox
// (every "+tag" of an address lands in the same inbox), nobody who unsubscribed.
// `welcomed_at` is set before the mail leaves, so that no run and no signup sends it twice.
// `welcome_failed_at` says when a mail last could not be sent: whoever failed waits behind
// everybody else, so that addresses no mail can go to hold up nobody.

// The inbox of an address in SQL, as `inboxOf` has it.
const INBOX = (column: string) => `regexp_replace(${column}, '\\+[^@]*@', '@')`

export type Welcomee = { id: string; email: string; name: string }

/**
 * At most this many welcome emails in any hour, hub-wide: they go to whatever address was
 * typed into the public form, and the limits on signups hold back one caller, not somebody
 * with many addresses. So this bounds what anybody can make the hub send. It is set where
 * signups in honest numbers never get: when it is reached, the admins are told
 * (lib/welcome.ts). The hourly catch-up (`welcomeEveryone`) welcomes those over it later.
 */
export const WELCOME_CAP_PER_HOUR = 300

/**
 * Marks this person as welcomed and returns them, if they are to get the welcome email now:
 * not welcomed yet, not unsubscribed, and nobody of their inbox welcomed. Null otherwise;
 * 'capped' if they are to get it but the last hour had `WELCOME_CAP_PER_HOUR` welcomes.
 * One lock for all claims decides between claims at the same moment and keeps the count
 * true. `email` is lower-cased.
 */
export function claimWelcome(email: string): Promise<Welcomee | 'capped' | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('welcome'))`
    const [person] = await tx.$queryRawUnsafe<Welcomee[]>(
      `SELECT id, email, name FROM users
       WHERE email = $1 AND welcomed_at IS NULL AND newsletter_unsubscribed_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM users other
           WHERE ${INBOX('other.email')} = ${INBOX('$1')} AND other.welcomed_at IS NOT NULL)`,
      email,
    )
    if (!person) return null
    const [{ count }] = await tx.$queryRaw<{ count: number }[]>`
      SELECT count(*)::int AS count FROM users
      WHERE welcomed_at > clock_timestamp() - interval '1 hour'`
    if (count >= WELCOME_CAP_PER_HOUR) return 'capped'
    await tx.$executeRaw`UPDATE users SET welcomed_at = clock_timestamp() WHERE id = ${person.id}`
    return person
  })
}

/** Takes the mark back when the mail could not be sent, and notes when it failed. */
export async function releaseWelcome(id: string): Promise<void> {
  await prisma.user.update({
    where: { id },
    data: { welcomedAt: null, welcomeFailedAt: new Date() },
  })
}

/**
 * The addresses still to welcome, one per inbox (whose inbox has had the mail is left out):
 * oldest signup first, and behind them those whose mail could not be sent, whoever failed
 * last at the very end. For the run to everyone, whose dry run counts them.
 */
export async function listUnwelcomed(): Promise<string[]> {
  const people = await prisma.user.findMany({
    select: {
      email: true,
      welcomedAt: true,
      welcomeFailedAt: true,
      newsletterUnsubscribedAt: true,
    },
    orderBy: { createdAt: 'asc' },
  })
  const done = new Set(people.filter((p) => p.welcomedAt).map((p) => inboxOf(p.email)))
  const waiting: { email: string; failedAt: number }[] = []
  for (const person of people) {
    const inbox = inboxOf(person.email)
    if (done.has(inbox) || person.newsletterUnsubscribedAt) continue
    done.add(inbox)
    waiting.push({ email: person.email, failedAt: person.welcomeFailedAt?.getTime() ?? 0 })
  }
  // A failed address falls back in line; the others keep the order of their signups.
  return waiting.sort((a, b) => a.failedAt - b.failedAt).map(({ email }) => email)
}
