import type { User } from '@/generated/prisma/client'
import { prisma } from './prisma'
import { IN_HUB } from './rules'

/** The signed-in person: their own row, which every access rule starts from (data/rules.ts). */
export type Person = User

/** For lib/session.ts, which has just checked the session of this id. */
export function getPerson(id: string): Promise<Person | null> {
  return prisma.user.findUnique({ where: { id } })
}

/**
 * Notes that the person, who is in the hub, visited it today, a day of the hub's: what
 * "Last active" shows of them (Spec 16). Once a day at most (lib/session.ts).
 */
export async function markActive(person: Person, today: string): Promise<void> {
  await prisma.user.updateMany({
    where: { id: person.id, ...IN_HUB },
    data: { lastActiveOn: new Date(today) },
  })
}

/** For sign-in, before there is a signed-in person. `email` is lower-cased by the caller. */
export function findPersonByEmail(email: string): Promise<Person | null> {
  return prisma.user.findUnique({ where: { email } })
}

/**
 * The admins' addresses: who hears of what the whole core team is to look at (an alarm,
 * feedback).
 */
export async function listAdminEmails(): Promise<string[]> {
  const admins = await prisma.user.findMany({ where: { isAdmin: true }, select: { email: true } })
  return admins.map(({ email }) => email)
}

/**
 * Who is emailed about what waits for the core team (Spec 19): an application to the hub, a
 * request, an application that nobody else reviews. The admins marked `reviewer`; while none
 * is marked, every admin, so that nothing comes in unheard. Every admin reads and decides
 * them in the hub all the same.
 */
export async function listReviewerEmails(): Promise<string[]> {
  const reviewers = await prisma.user.findMany({
    where: { isAdmin: true, reviewer: true },
    select: { email: true },
  })
  return reviewers.length > 0 ? reviewers.map(({ email }) => email) : listAdminEmails()
}
