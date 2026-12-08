import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { circlesOf, readDigest, setCircles } from './circle-digests'
import type { Person } from './people'
import { prisma } from './prisma'
import { getsCircles, WITH_CIRCLES } from './rules'

// Rule 69: who gets the email of new local circles near them, whether it comes, and what it lists
// for them. The loop that claims and sends it: lib/circle-digests.test.ts.

const DAY = 86_400_000
const since = new Date('2026-12-07T13:00:00Z')
const until = new Date('2026-12-14T13:00:00Z')
/** A moment `days` after `since`. */
const at = (days: number) => new Date(since.getTime() + days * DAY)

// Asheville, NC, and ZIP codes around it: Weaverville about 9 miles away, Hendersonville about
// 20, Greenville, SC, about 55.
const ASHEVILLE = '28801'
const WEAVERVILLE = '28787'
const HENDERSONVILLE = '28739'
const GREENVILLE = '29609'

let reader: Person, starter: Person

beforeEach(async () => {
  reader = await createPerson({ name: 'Rita Reader', zip: ASHEVILLE, state: 'NC' })
  starter = await createPerson({ name: 'Jane Doe', zip: WEAVERVILLE, state: 'NC' })
})

/** A local circle created at `created`, at a ZIP code, with its creator in it where it has one. */
async function circle(
  name: string,
  created: Date,
  data: Parameters<typeof createGroup>[0] & { creatorId?: string | null } = {},
) {
  const group = await createGroup({
    kind: 'local_community',
    byApplication: false,
    listed: false,
    name,
    slug: name.toLowerCase().replaceAll(' ', '-'),
    zip: WEAVERVILLE,
    creatorId: starter.id,
    createdAt: created,
    ...data,
  })
  if (group.creatorId) await createMembership(group.creatorId, group.id, 'member')
  return group
}

const names = (circles: { name: string }[] | null) => circles?.map(({ name }) => name) ?? null

describe('rule 69: the email of new local circles near you (since 2026-12-08)', () => {
  it('may go to whoever is in the hub with a ZIP code', async () => {
    const trial = await createPerson({ standing: 'trial', zip: HENDERSONVILLE })
    const noZip = await createPerson({ name: 'No Zip' })
    const applicant = await createPerson({ standing: 'applied', zip: ASHEVILLE })
    const signedUp = await createPerson({ standing: 'signed_up', zip: ASHEVILLE })
    const ids = (await prisma.user.findMany({ where: WITH_CIRCLES, select: { id: true } }))
      .map(({ id }) => id)
      .sort()
    expect(ids).toEqual([reader.id, starter.id, trial.id].sort())
    expect([reader, trial, noZip, applicant, signedUp].map(getsCircles)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ])
  })

  it('comes by default, not to whoever unsubscribed from the newsletter, as each sets it', async () => {
    const unsubscribed = await createPerson({
      zip: ASHEVILLE,
      newsletterUnsubscribedAt: new Date(),
    })
    expect(circlesOf(reader)).toEqual({ on: true, byDefault: true })
    expect(circlesOf(unsubscribed)).toEqual({ on: false, byDefault: false })
    expect(await setCircles(reader, false)).toBe(true)
    expect(await setCircles(unsubscribed, true)).toBe(true)
    const fresh = async (person: Person) =>
      circlesOf(await prisma.user.findUniqueOrThrow({ where: { id: person.id } }))
    expect(await fresh(reader)).toEqual({ on: false, byDefault: true })
    expect(await fresh(unsubscribed)).toEqual({ on: true, byDefault: false })
  })

  it('is nobody’s to read or set who may not get it: outside the hub, or without a ZIP code', async () => {
    await circle('Weaverville circle', at(1))
    const outside = await createPerson({ standing: 'signed_up', zip: ASHEVILLE })
    const noZip = await createPerson()
    for (const person of [outside, noZip]) {
      expect(circlesOf(person)).toBeNull()
      expect(await setCircles(person, false)).toBe(false)
      expect(await readDigest(person, since, until)).toBeNull()
    }
    expect((await prisma.user.findUniqueOrThrow({ where: { id: outside.id } })).circleEmails).toBe(
      null,
    )
    // Nor of whoever turned it off since it was claimed.
    await setCircles(reader, false)
    const off = await prisma.user.findUniqueOrThrow({ where: { id: reader.id } })
    expect(await readDigest(off, since, until)).toBeNull()
  })

  it('lists the circles started near the reader since, that show, are circles still and are none of theirs, the nearest first', async () => {
    await circle('Weaverville circle', at(2))
    await circle('Hendersonville circle', at(1), { zip: HENDERSONVILLE })
    // Before or after the email's span, too far, hidden, a local group by now.
    await circle('Old circle', at(-1))
    await circle('Later circle', at(8))
    await circle('Greenville circle', at(1), { zip: GREENVILLE })
    await circle('Hidden circle', at(1), { hidden: true })
    await circle('Black Mountain for a Pause', at(1), { kind: 'local_group' })
    // The reader's own: one they started, and one they joined.
    await circle('Own circle', at(1), { creatorId: reader.id })
    const joined = await circle('Joined circle', at(1))
    await createMembership(reader.id, joined.id, 'member')
    // One shown again in the span after it was hidden counts from then; one created hidden in
    // the span and shown after it, from after it.
    await circle('Shown again', at(-30), { zip: ASHEVILLE, shownAt: at(3) })
    await circle('Shown later', at(1), { shownAt: at(9) })
    expect(names(await readDigest(reader, since, until))).toEqual([
      'Shown again',
      'Weaverville circle',
      'Hendersonville circle',
    ])
  })

  it('says how far each is, who started it as the reader reads the name, and who else is in it', async () => {
    const weaverville = await circle('Weaverville circle', at(1))
    await createMembership((await createPerson()).id, weaverville.id, 'member')
    // One an admin added, with nobody in it.
    await circle('Hendersonville circle', at(1), { zip: HENDERSONVILLE, creatorId: null })
    const [near, added] = (await readDigest(reader, since, until))!
    expect(near).toMatchObject({ name: 'Weaverville circle', starter: 'Jane D.', others: 1 })
    expect(near.miles).toBeGreaterThan(5)
    expect(near.miles).toBeLessThan(15)
    expect(added).toMatchObject({ name: 'Hendersonville circle', starter: null, others: 0 })
    expect(added.miles).toBeLessThanOrEqual(30)
  })
})
