import { inboxOf } from '@/lib/email-address'
import { prisma } from './prisma'

// Who gets the welcome email (Spec 5): everyone who signed up, once, one mail per inbox
// (every "+tag" of an address lands in the same inbox), nobody who unsubscribed.
// `welcomed_at` is set before the mail leaves, so that no run and no signup sends it twice.

// The inbox of an address in SQL, as `inboxOf` has it.
const INBOX = (column: string) => `regexp_replace(${column}, '\\+[^@]*@', '@')`

export type Welcomee = { id: string; email: string; name: string }

/**
 * Marks this person as welcomed and returns them, if they are to get the welcome email now:
 * not welcomed yet, not unsubscribed, and nobody of their inbox welcomed. Null otherwise.
 * A lock per inbox decides between two claims at the same moment. `email` is lower-cased.
 */
export function claimWelcome(email: string): Promise<Welcomee | null> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${inboxOf(email)}))`
    const rows = await tx.$queryRawUnsafe<Welcomee[]>(
      `UPDATE users SET welcomed_at = now()
       WHERE email = $1 AND welcomed_at IS NULL AND newsletter_unsubscribed_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM users other
           WHERE ${INBOX('other.email')} = ${INBOX('$1')} AND other.welcomed_at IS NOT NULL)
       RETURNING id, email, name`,
      email,
    )
    return rows[0] ?? null
  })
}

/** Takes the mark back when the mail could not be sent. */
export async function releaseWelcome(id: string): Promise<void> {
  await prisma.user.update({ where: { id }, data: { welcomedAt: null } })
}

/**
 * The addresses still to welcome, oldest signup first, one per inbox (whose inbox has had
 * the mail is left out): for the one-time run, whose dry run counts them.
 */
export async function listUnwelcomed(): Promise<string[]> {
  const people = await prisma.user.findMany({
    select: { email: true, welcomedAt: true, newsletterUnsubscribedAt: true },
    orderBy: { createdAt: 'asc' },
  })
  const done = new Set(people.filter((p) => p.welcomedAt).map((p) => inboxOf(p.email)))
  const emails: string[] = []
  for (const person of people) {
    const inbox = inboxOf(person.email)
    if (done.has(inbox) || person.newsletterUnsubscribedAt) continue
    done.add(inbox)
    emails.push(person.email)
  }
  return emails
}
