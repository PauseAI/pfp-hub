import { prisma } from './prisma'

// The newsletter flag of a profile (Spec 25): set when MailerLite says the person unsubscribed,
// through its webhook or in its answer to the mirror (lib/newsletter.ts).

/** Sets the flag on the person with this address, if the hub has them and it is not set yet. */
export async function markUnsubscribed(email: string): Promise<boolean> {
  const { count } = await prisma.user.updateMany({
    where: { email: email.toLowerCase(), newsletterUnsubscribedAt: null },
    data: { newsletterUnsubscribedAt: new Date() },
  })
  return count > 0
}

/** What the mirror sends of a person. */
export type Subscriber = { email: string; name: string; state: string | null; zip: string | null }

/** Everyone who signed up, oldest first: for the run that mirrors them all. */
export function listSubscribers(): Promise<Subscriber[]> {
  return prisma.user.findMany({
    select: { email: true, name: true, state: true, zip: true },
    orderBy: { createdAt: 'asc' },
  })
}
