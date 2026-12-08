import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { digestOf, readDigest, setDigest } from './digests'
import type { Person } from './people'
import { prisma } from './prisma'
import { listNewProjects } from './projects'
import { getsDigest, withDigest } from './rules'

// Rule 69: who gets the email of the hub's new projects, how often, and what it lists for them.
// The loop that claims and sends it: lib/digests.test.ts.

const DAY = 86_400_000
const since = new Date('2026-12-07T13:00:00Z')
const until = new Date('2026-12-14T13:00:00Z')
/** A moment `days` after `since`. */
const at = (days: number) => new Date(since.getTime() + days * DAY)

let admin: Person, member: Person

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  member = await createPerson({ name: 'Member' })
})

afterEach(() => {
  vi.unstubAllEnvs()
})

/** A project listed for everyone at `listed`, as the database notes it; open to apply to. */
async function listedAt(listed: Date, data: Parameters<typeof createGroup>[0] = {}) {
  const project = await createGroup({ kind: 'collab', ...data })
  await prisma.group.update({ where: { id: project.id }, data: { listedAt: listed } })
  return project
}

const names = (cards: { name: string }[] | null) => cards?.map(({ name }) => name) ?? null

describe('rule 69: the email of the hub’s new projects (since 2026-12-08)', () => {
  it('goes to whoever is in the hub, by its switch: the admins alone, or everyone', async () => {
    const trial = await createPerson({ standing: 'trial' })
    const applicant = await createPerson({ standing: 'applied', isAdmin: true })
    const signedUp = await createPerson({ standing: 'signed_up' })
    const ids = async () =>
      (await prisma.user.findMany({ where: withDigest(), select: { id: true } }))
        .map(({ id }) => id)
        .sort()
    vi.stubEnv('PROJECT_DIGEST', 'everyone')
    expect(await ids()).toEqual([admin.id, member.id, trial.id].sort())
    expect([admin, member, trial, applicant, signedUp].map(getsDigest)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ])
    // Admins alone, as anything that is not "everyone" has it: an admin outside the hub neither.
    for (const position of ['admins', 'on']) {
      vi.stubEnv('PROJECT_DIGEST', position)
      expect(await ids()).toEqual([admin.id])
      expect([admin, member, applicant].map(getsDigest)).toEqual([true, false, false])
    }
  })

  it('comes weekly by default, never for whoever unsubscribed from the newsletter, as each sets it', async () => {
    const unsubscribed = await createPerson({ newsletterUnsubscribedAt: new Date() })
    expect(digestOf(member)).toEqual({ frequency: 'weekly', byDefault: 'weekly' })
    expect(digestOf(unsubscribed)).toEqual({ frequency: 'never', byDefault: 'never' })
    expect(await setDigest(member, 'monthly')).toBe(true)
    expect(await setDigest(unsubscribed, 'weekly')).toBe(true)
    const fresh = async (person: Person) =>
      digestOf((await prisma.user.findUniqueOrThrow({ where: { id: person.id } }))!)
    expect(await fresh(member)).toEqual({ frequency: 'monthly', byDefault: 'weekly' })
    expect(await fresh(unsubscribed)).toEqual({ frequency: 'weekly', byDefault: 'never' })
  })

  it('is nobody’s to read or set who does not get it: outside the hub, or past the switch', async () => {
    const outside = await createPerson({ standing: 'signed_up' })
    await listedAt(at(1), { name: 'Flyers' })
    expect(digestOf(outside)).toBeNull()
    expect(await setDigest(outside, 'never')).toBe(false)
    expect(await readDigest(outside, since, until)).toBeNull()
    expect(await listNewProjects(outside, since, until)).toEqual([])
    vi.stubEnv('PROJECT_DIGEST', 'admins')
    expect(digestOf(member)).toBeNull()
    expect(await setDigest(member, 'monthly')).toBe(false)
    expect(await readDigest(member, since, until)).toBeNull()
    expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).projectDigest).toBe(
      null,
    )
    expect(names(await readDigest(admin, since, until))).toEqual(['Flyers'])
    // Whoever set it to never since it was claimed gets nothing.
    await setDigest(admin, 'never')
    const turnedOff = await prisma.user.findUniqueOrThrow({ where: { id: admin.id } })
    expect(await readDigest(turnedOff, since, until)).toBeNull()
  })

  it('lists the projects listed for everyone since, that show to everyone, have not ended and are none of the reader’s', async () => {
    await listedAt(at(1), { name: 'Banner painting' })
    await listedAt(at(2), { name: 'Town hall questions', kind: 'quest', byApplication: false })
    // Listed before or after it, never listed, or listed before the database noted it.
    await listedAt(at(-1), { name: 'Old' })
    await listedAt(at(7), { name: 'Later' })
    await createGroup({ kind: 'collab', name: 'Unlisted', listed: false })
    const unnoted = await createGroup({ kind: 'collab', name: 'Unnoted' })
    await prisma.group.update({ where: { id: unnoted.id }, data: { listedAt: null } })
    // Hidden, also from an admin, ended, a template, a quest nobody joins: none of them.
    await listedAt(at(1), { name: 'Hidden', hidden: true })
    await listedAt(at(1), { name: 'Ended', ended: 'done' })
    await listedAt(at(1), { name: 'Template', template: true })
    await listedAt(at(1), { name: 'Get started', kind: 'quest', enrolls: 'everyone' })
    // Theirs: they are in it, wait on it, or created it.
    const joined = await listedAt(at(1), { name: 'Joined' })
    await createMembership(member.id, joined.id, 'member')
    const waiting = await listedAt(at(1), { name: 'Waiting' })
    await createMembership(member.id, waiting.id, 'pending')
    await listedAt(at(1), { name: 'Created', creatorId: member.id })
    // Listed long ago, hidden since, and shown again in the week: new; shown again after it, not yet.
    await listedAt(at(-30), { name: 'Shown again', shownAt: at(3) })
    await listedAt(at(-30), { name: 'Shown later', shownAt: at(8) })
    // Listed in the week while it was hidden, and shown after it: not yet.
    await listedAt(at(2), { name: 'Listed while hidden', shownAt: at(9) })
    // The recommended first, in their order, then by name.
    await listedAt(at(3), { name: 'Zine', recommended: 2 })
    await listedAt(at(3), { name: 'Yard signs', recommended: 1 })
    expect(names(await listNewProjects(member, since, until))).toEqual([
      'Yard signs',
      'Zine',
      'Banner painting',
      'Shown again',
      'Town hall questions',
    ])
    expect(names(await readDigest(member, since, until))).toEqual(
      names(await listNewProjects(member, since, until)),
    )
    // The admin has no part in Joined, Waiting or Created.
    expect(names(await listNewProjects(admin, since, until))).toEqual([
      'Yard signs',
      'Zine',
      'Banner painting',
      'Created',
      'Joined',
      'Shown again',
      'Town hall questions',
      'Waiting',
    ])
  })

  it('notes when a project is listed, as it is added listed or later, and keeps it while it stays listed', async () => {
    const added = await createGroup({ kind: 'collab', listed: true })
    const later = await createGroup({ kind: 'collab', listed: false })
    const noted = async (id: string) =>
      (await prisma.group.findUniqueOrThrow({ where: { id } })).listedAt
    expect(await noted(added.id)).not.toBeNull()
    expect(await noted(later.id)).toBeNull()
    await prisma.group.update({ where: { id: later.id }, data: { listed: true } })
    const first = await noted(later.id)
    expect(first).not.toBeNull()
    await prisma.group.update({ where: { id: later.id }, data: { listed: true, name: 'Renamed' } })
    expect(await noted(later.id)).toEqual(first)
    // Unlisted and listed again: from then.
    await prisma.group.update({ where: { id: later.id }, data: { listed: false } })
    expect(await noted(later.id)).toEqual(first)
    await new Promise((resolve) => setTimeout(resolve, 10))
    await prisma.group.update({ where: { id: later.id }, data: { listed: true } })
    expect((await noted(later.id))!.getTime()).toBeGreaterThan(first!.getTime())
  })
})
