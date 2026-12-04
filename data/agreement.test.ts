import { describe, expect, it } from 'vitest'
import { AGREEMENT_VERSION } from '@/lib/agreement'
import { createPerson } from '@/test/factories'
import { listSignatures, signAgreement } from './agreement'
import { prisma } from './prisma'
import { hasSigned } from './rules'

describe('rule 66: whoever is in the hub has signed the volunteer agreement', () => {
  it('lets whoever is in the hub or applies sign for themselves, as the name they typed', async () => {
    for (const standing of ['signed_up', 'trial', 'member'] as const) {
      const person = await createPerson({ standing })
      expect(hasSigned(person)).toBe(false)
      expect(await signAgreement(person, 'Jane Q. Doe')).toBe(true)
      const signed = await prisma.user.findUniqueOrThrow({ where: { id: person.id } })
      expect(signed).toMatchObject({
        agreementVersion: AGREEMENT_VERSION,
        agreementName: 'Jane Q. Doe',
      })
      expect(signed.agreementSignedAt).toBeInstanceOf(Date)
      expect(hasSigned(signed)).toBe(true)
    }
  })

  it('lets nobody sign whose application is sent, who is invited, or who was taken out since', async () => {
    for (const standing of ['applied', 'invited'] as const) {
      const person = await createPerson({ standing })
      expect(await signAgreement(person, 'Jane Doe')).toBe(false)
    }
    // Out of the hub between page and click: the write asks again.
    const out = await createPerson({ standing: 'member' })
    await prisma.user.update({ where: { id: out.id }, data: { standing: 'applied' } })
    expect(await signAgreement(out, 'Jane Doe')).toBe(false)
    expect(await prisma.user.count({ where: { agreementVersion: { not: null } } })).toBe(0)
  })

  it('asks the current version again of whoever signed an earlier one', () => {
    expect(hasSigned({ agreementVersion: AGREEMENT_VERSION - 1 })).toBe(false)
    expect(hasSigned({ agreementVersion: null })).toBe(false)
    expect(hasSigned({ agreementVersion: AGREEMENT_VERSION })).toBe(true)
  })

  it('shows admins alone who has signed and who has not, of everyone in the hub', async () => {
    const admin = await createPerson({ name: 'Admin', isAdmin: true })
    const member = await createPerson({ name: 'Member' })
    const earlier = await createPerson({
      name: 'Earlier',
      agreementVersion: AGREEMENT_VERSION - 1,
      agreementName: 'E. Earlier',
      agreementSignedAt: new Date('2026-12-01'),
    })
    // Whoever is not in the hub is in neither list, signed or not.
    const applicant = await createPerson({ name: 'Applicant', standing: 'applied' })
    await prisma.user.update({
      where: { id: applicant.id },
      data: { agreementVersion: AGREEMENT_VERSION, agreementName: 'Applicant' },
    })
    await signAgreement(member, 'Member Person')
    expect(await listSignatures(member)).toBeNull()
    const list = await listSignatures(admin)
    expect(list?.signed.map(({ id, agreementName }) => [id, agreementName])).toEqual([
      [member.id, 'Member Person'],
    ])
    expect(list?.unsigned.map(({ id }) => id)).toEqual([admin.id, earlier.id])
    expect(list?.unsigned[1]).toMatchObject({ agreementVersion: AGREEMENT_VERSION - 1 })
  })
})
