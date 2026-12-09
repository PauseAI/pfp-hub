import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { NAME_MAX } from '@/lib/text'
import { addGroup, addRole, updateContent, updateRole } from './manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { updateOwnProfile } from './profiles'
import { createProject, createTemplate } from './projects'
import { recordSignup } from './signups'
import { createCommunity } from './teams'

// A name has `NAME_MAX` characters at most, of a person, a group and a team's role (lib/text.ts;
// Simon, 2026-12-01): whatever the form, `data/` refuses a longer one and writes nothing. The
// forms refuse it before, and come back as they were typed (lib/*.test.ts). A character is a
// code point, as Postgres counts it: 100 emoji are a name, 101 letters are not.

const longest = '🎈'.repeat(NAME_MAX)
const tooLong = 'n'.repeat(NAME_MAX + 1)

let admin: Person, member: Person
let team: { id: string }

const groups = () => prisma.group.count()

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  member = await createPerson({ name: 'Member' })
  team = await createGroup({ kind: 'national_team', name: 'Comms', slug: 'comms' })
  await createMembership(member.id, team.id, 'member')
})

describe('a name longer than a name may be', () => {
  it('creates no project, template, local circle or team', async () => {
    const before = await groups()
    const project = {
      kind: 'quest',
      description: '',
      list: false,
      template: null,
      team: null,
    } as const
    expect(await createProject(member, { ...project, name: tooLong })).toBeNull()
    const template = { kind: 'collab', description: '', templateLine: '', resources: '' } as const
    expect(await createTemplate(admin, { ...template, name: tooLong })).toBeNull()
    // A local circle's name is its town's: "<town> for a Pause".
    const town = 'a'.repeat(NAME_MAX)
    expect(await createCommunity(member, { town, description: '' })).toBeNull()
    const added = { kind: 'national_team', byApplication: true, enrolls: null } as const
    expect(await addGroup(admin, added, { name: tooLong })).toBeNull()
    expect(await groups()).toBe(before)

    expect(await createProject(member, { ...project, name: longest })).not.toBeNull()
    expect(await addGroup(admin, added, { name: longest })).not.toBeNull()
    expect(await prisma.group.count({ where: { name: longest } })).toBe(2)
  })

  it('renames no group', async () => {
    expect(await updateContent(admin, team.id, { name: tooLong, description: 'New' })).toBe(false)
    expect(await prisma.group.findUniqueOrThrow({ where: { id: team.id } })).toMatchObject({
      name: 'Comms',
      description: '',
    })
    expect(await updateContent(admin, team.id, { name: longest })).toBe(true)
  })

  it('adds and renames no team’s role', async () => {
    const holders = [member.id]
    expect(
      await addRole(admin, team.id, { name: tooLong, description: '', holders, several: false }),
    ).toBe(false)
    expect(await prisma.role.count()).toBe(0)
    expect(
      await addRole(admin, team.id, { name: 'Press', description: '', holders, several: false }),
    ).toBe(true)
    const { id } = await prisma.role.findFirstOrThrow()
    expect(await updateRole(admin, id, { name: tooLong })).toBeNull()
    expect(await prisma.role.findUniqueOrThrow({ where: { id } })).toMatchObject({ name: 'Press' })
    expect(await updateRole(admin, id, { name: longest })).not.toBeNull()
  })

  it('names no person, on the profile or at a signup', async () => {
    await updateOwnProfile(member, { name: tooLong, about: 'Changed' })
    expect(await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).toMatchObject({
      name: 'Member',
      about: null,
    })
    await updateOwnProfile(member, { name: longest })
    expect((await prisma.user.findUniqueOrThrow({ where: { id: member.id } })).name).toBe(longest)

    const signup = { email: 'new@example.com', zip: '28801', state: 'NC', source: null }
    await expect(recordSignup({ ...signup, name: tooLong })).rejects.toThrow(RangeError)
    expect(await prisma.user.count({ where: { email: signup.email } })).toBe(0)
    expect(await recordSignup({ ...signup, name: longest })).toBe('created')
  })
})
