import { AGREEMENT_VERSION } from '@/lib/agreement'
import type { Person } from './people'
import { prisma } from './prisma'
import { hasSigned, IN_HUB, inHub, isAdmin } from './rules'

/**
 * Rule 66: the person signs the volunteer agreement's current version, as the full name they
 * typed (`readSignature`, lib/agreement.ts), for themselves alone: whoever is in the hub, and
 * whoever has signed up, as they send the application. Not whoever is invited, who signs once
 * they are in, nor whoever has applied, whose application is sent. False where they may not.
 */
export async function signAgreement(person: Person, name: string): Promise<boolean> {
  if (!inHub(person) && person.standing !== 'signed_up') return false
  const { count } = await prisma.user.updateMany({
    where: { id: person.id, standing: { in: ['signed_up', 'trial', 'member'] } },
    data: {
      agreementVersion: AGREEMENT_VERSION,
      agreementName: name,
      agreementSignedAt: new Date(),
    },
  })
  return count === 1
}

/**
 * Rule 66: for admins alone, everyone in the hub by what they signed: who has signed the
 * current version, as whom and when, the latest first; and who has not, by name, with the
 * version they signed before, if any. Null for anybody else.
 */
export async function listSignatures(person: Person) {
  if (!isAdmin(person)) return null
  const people = await prisma.user.findMany({
    where: IN_HUB,
    select: {
      id: true,
      name: true,
      email: true,
      agreementVersion: true,
      agreementName: true,
      agreementSignedAt: true,
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
  })
  const signed = people
    .filter(hasSigned)
    .sort((a, b) => (b.agreementSignedAt?.getTime() ?? 0) - (a.agreementSignedAt?.getTime() ?? 0))
  return { signed, unsigned: people.filter((one) => !hasSigned(one)) }
}
