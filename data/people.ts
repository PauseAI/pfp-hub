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

/** The admins' addresses: who hears of what nobody in particular is to decide or look at. */
export async function listAdminEmails(): Promise<string[]> {
  const admins = await prisma.user.findMany({ where: { isAdmin: true }, select: { email: true } })
  return admins.map(({ email }) => email)
}
