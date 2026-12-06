import { describe, expect, it } from 'vitest'
import { prisma } from '@/data/prisma'
import { JOIN_URL } from '@/lib/links'
import { createPerson } from '@/test/factories'
import { type Account, categorize, fits, hubLink, type Plan } from './hub-link'

// The newsletter's hub button (`npm run newsletter-links`): which address a subscriber gets, and
// the check of what was written.

const account = (standing: Account['standing'], isAdmin = false): Account => ({
  id: 'someone',
  standing,
  isAdmin,
})

describe('the category of a subscriber', () => {
  it('is the first that fits', () => {
    expect(categorize(account('trial'), true)).toBe('in_hub')
    expect(categorize(account('member'), false)).toBe('in_hub')
    expect(categorize(account('signed_up', true), true)).toBe('in_hub')
    expect(categorize(account('signed_up'), true)).toBe('volunteer')
    // The invitation would let a pending application in past its review.
    expect(categorize(account('applied'), true)).toBe('application')
    expect(categorize(account('invited'), true)).toBe('application')
    expect(categorize(account('signed_up'), false)).toBe('application')
    expect(categorize(account('applied'), false)).toBe('application')
    expect(categorize(undefined, true)).toBe('no_account')
    expect(categorize(undefined, false)).toBe('no_account')
  })
})

describe('a hub link', () => {
  it('is the plain address where it is not a personal one', async () => {
    const directLink = { id: 'link', token: 'old-form' }
    const join: Plan = { directLink, inviteNoAccount: 'join' }
    const direct: Plan = { directLink, inviteNoAccount: 'direct' }
    expect(await hubLink('in_hub', account('member'), true, join)).toBe('https://hub.test')
    expect(await hubLink('no_account', undefined, true, join)).toBe(JOIN_URL)
    expect(await hubLink('no_account', undefined, true, direct)).toBe(
      'https://hub.test/join/old-form',
    )
    expect(await hubLink('no_account', undefined, false, direct)).toBe(JOIN_URL)
    expect(await fits('https://hub.test', 'a@example.com', 'in_hub', false, join)).toBe(true)
    expect(await fits(JOIN_URL, 'a@example.com', 'no_account', true, direct)).toBe(false)
    expect(await fits(null, 'a@example.com', 'no_account', false, join)).toBe(false)
    expect(await prisma.signInLink.count()).toBe(0)
  })

  it("signs in the subscriber's own account, with the invitation where it is a volunteer's", async () => {
    const directLink = await prisma.directLink.create({
      data: { token: 'old-form', label: 'Old form', lastDay: new Date('2099-01-01') },
      select: { id: true, token: true },
    })
    const plan: Plan = { directLink, inviteNoAccount: 'join' }
    const jane = await createPerson({ email: 'jane@example.com', standing: 'signed_up' })
    await createPerson({ email: 'john@example.com', standing: 'signed_up' })
    const volunteer = await hubLink('volunteer', jane, true, plan)
    const applying = await hubLink('application', jane, false, plan)
    expect(volunteer).toMatch(
      /^https:\/\/hub\.test\/sign-in\/link\?token=[\w-]{43}&next=%2Fjoin%2Fold-form$/,
    )
    expect(applying).toMatch(/^https:\/\/hub\.test\/sign-in\/link\?token=[\w-]{43}$/)
    expect(await fits(volunteer, jane.email, 'volunteer', true, plan)).toBe(true)
    expect(await fits(applying, jane.email, 'application', false, plan)).toBe(true)

    // Another's account, the other kind, the plain address, another site.
    expect(await fits(volunteer, 'john@example.com', 'volunteer', true, plan)).toBe(false)
    expect(await fits(applying, 'john@example.com', 'application', false, plan)).toBe(false)
    expect(await fits(applying, jane.email, 'volunteer', true, plan)).toBe(false)
    expect(await fits(volunteer, jane.email, 'application', false, plan)).toBe(false)
    expect(await fits(applying, jane.email, 'in_hub', false, plan)).toBe(false)
    expect(await fits('https://hub.test', jane.email, 'application', false, plan)).toBe(false)
    const elsewhere = applying.replace('https://hub.test', 'https://hub.example')
    expect(await fits(elsewhere, jane.email, 'application', false, plan)).toBe(false)
    // The volunteer's page after it, without the invitation.
    const uninvited = `${applying}&next=%2Fjoin%2Fold-form`
    expect(await fits(uninvited, jane.email, 'volunteer', true, plan)).toBe(false)
    const unknown = applying.replace(/token=[\w-]+/, `token=${'a'.repeat(43)}`)
    expect(await fits(unknown, jane.email, 'application', false, plan)).toBe(false)
  })
})
