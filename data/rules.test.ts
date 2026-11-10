import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { getGroup, listGroups, listOwnGroups } from './groups'
import { joinQuickActions, listApplications, listMembers, listOwnMemberships } from './memberships'
import type { Person } from './people'
import { prisma } from './prisma'
import { getProfile, updateOwnProfile } from './profiles'
import { setStepDone } from './progress'

// One test per access rule of data/rules.ts, on the same small world:
// a stream led by `lead` with a member, an applicant and a rejected applicant; a local group
// of another lead that only `member` is in too; an admin; and a stranger who is in nothing.

let lead: Person, otherLead: Person, member: Person, applicant: Person, rejected: Person
let stranger: Person, admin: Person
let stream: { id: string; slug: string }, localGroup: { id: string; slug: string }

beforeEach(async () => {
  lead = await createPerson({ name: 'Lead' })
  otherLead = await createPerson({ name: 'Other Lead' })
  member = await createPerson({ name: 'Member', about: 'About the member', hours: 'from_2_to_5' })
  applicant = await createPerson({
    name: 'Applicant',
    about: 'About the applicant',
    zip: '52240',
    state: 'IA',
  })
  rejected = await createPerson({ name: 'Rejected' })
  stranger = await createPerson({ name: 'Stranger', about: 'About the stranger' })
  admin = await createPerson({ name: 'Admin', isAdmin: true })

  stream = await createGroup({
    kind: 'stream',
    name: 'Town halls',
    slug: 'town-halls',
    leadId: lead.id,
    description: 'Public description',
    expectations: 'Public expectations',
    instructions: 'Instructions for members',
    resources: 'Resources for members',
    discordChannelId: '123',
  })
  await prisma.step.createMany({
    data: [
      { groupId: stream.id, position: 2, title: 'Second step' },
      { groupId: stream.id, position: 1, title: 'First step', minutes: 30, body: 'How to' },
    ],
  })
  localGroup = await createGroup({
    kind: 'local_group',
    name: 'Iowa City',
    slug: 'iowa-city',
    leadId: otherLead.id,
    meetingLine: 'Thursday 7 pm, the library',
    lumaUrl: 'https://lu.ma/iowa-city',
  })
  await createMembership(member.id, stream.id, 'member', 'I would like to help')
  await createMembership(applicant.id, stream.id, 'pending', 'Please let me in')
  await createMembership(rejected.id, stream.id, 'rejected', 'Me too')
  await createMembership(member.id, localGroup.id, 'member')
})

describe('rule 1: anyone signed in reads the public content', () => {
  it('lists every group with its lead and size, and the reader’s own status', async () => {
    const groups = await listGroups(stranger)

    expect(groups).toMatchObject([
      {
        name: 'Iowa City',
        kind: 'local_group',
        lead: { name: 'Other Lead' },
        memberCount: 1,
        membership: null,
      },
      {
        name: 'Town halls',
        kind: 'stream',
        lead: { name: 'Lead' },
        memberCount: 1,
        membership: null,
      },
    ])
    expect(await listGroups(stranger, 'local_group')).toHaveLength(1)
    expect((await listGroups(applicant)).map((g) => g.membership)).toEqual([null, 'pending'])
  })

  it('shows a group’s page with its steps in order, but not what it keeps for members', async () => {
    const page = await getGroup(stranger, 'town-halls')

    expect(page).toMatchObject({
      description: 'Public description',
      expectations: 'Public expectations',
      memberCount: 1,
      membership: null,
      canManage: false,
      memberContent: null,
    })
    expect(page?.steps.map((step) => step.title)).toEqual(['First step', 'Second step'])
    expect(JSON.stringify(page)).not.toContain('for members')
    expect(JSON.stringify(await listGroups(stranger))).not.toContain('for members')
  })

  it('has nothing at an address no group has', async () => {
    expect(await getGroup(stranger, 'no-such-group')).toBeNull()
  })
})

describe('rule 2: a person reads their own rows', () => {
  it('lists their memberships and applications, with what they wrote, and nobody else’s', async () => {
    expect(await listOwnMemberships(member)).toMatchObject([
      { status: 'member', applicationText: null, group: { slug: 'iowa-city' } },
      { status: 'member', applicationText: 'I would like to help', group: { slug: 'town-halls' } },
    ])
    expect(await listOwnMemberships(applicant)).toMatchObject([
      { status: 'pending', applicationText: 'Please let me in' },
    ])
    expect(await listOwnMemberships(stranger)).toEqual([])
  })

  it('shows them their own profile in full', async () => {
    expect(await getProfile(applicant, applicant.id)).toMatchObject({
      name: 'Applicant',
      about: 'About the applicant',
      zip: '52240',
      state: 'IA',
    })
  })

  it('lists what they are in, wait on or lead, with their own progress and nobody else’s', async () => {
    const [first] = (await getGroup(member, 'town-halls'))!.steps
    await setStepDone(member, first.id, true)

    expect(await listOwnGroups(member)).toMatchObject([
      { slug: 'iowa-city', membership: 'member', meetingLine: 'Thursday 7 pm, the library' },
      {
        slug: 'town-halls',
        membership: 'member',
        steps: [
          { title: 'First step', done: true },
          { title: 'Second step', done: false },
        ],
      },
    ])
    expect((await getGroup(member, 'town-halls'))?.steps.map((step) => step.done)).toEqual([
      true,
      false,
    ])
    // Somebody else's progress is not theirs.
    expect((await getGroup(lead, 'town-halls'))?.steps.map((step) => step.done)).toEqual([
      false,
      false,
    ])
    expect(await listOwnGroups(applicant)).toMatchObject([
      { slug: 'town-halls', membership: 'pending', meetingLine: null },
    ])
    expect(await listOwnGroups(lead)).toMatchObject([{ slug: 'town-halls', membership: null }])
    expect(await listOwnGroups(rejected)).toEqual([])
    expect(await listOwnGroups(stranger)).toEqual([])
  })

  it('keeps a group’s next meeting from an applicant’s list', async () => {
    await createMembership(applicant.id, localGroup.id, 'pending')

    const own = await listOwnGroups(applicant)

    expect(own.map((group) => group.slug)).toEqual(['iowa-city', 'town-halls'])
    expect(JSON.stringify(own)).not.toContain('the library')
  })
})

describe('rule 3: a member reads what their group keeps for members', () => {
  it('shows a member the instructions, resources, meeting and channel', async () => {
    expect((await getGroup(member, 'town-halls'))?.memberContent).toEqual({
      instructions: 'Instructions for members',
      resources: 'Resources for members',
      meetingLine: '',
      lumaUrl: null,
      discordChannelId: '123',
    })
    expect((await getGroup(member, 'iowa-city'))?.memberContent).toMatchObject({
      meetingLine: 'Thursday 7 pm, the library',
      lumaUrl: 'https://lu.ma/iowa-city',
    })
  })

  it('shows a member who else is a member, and no applicants', async () => {
    expect(await listMembers(member, stream.id)).toEqual([{ id: member.id, name: 'Member' }])
  })

  it('shows none of it to an applicant, a rejected applicant or a stranger', async () => {
    for (const person of [applicant, rejected, stranger]) {
      expect((await getGroup(person, 'town-halls'))?.memberContent).toBeNull()
      expect(await listMembers(person, stream.id)).toBeNull()
    }
  })

  it('shows none of it to a member or lead of another group', async () => {
    await createMembership(stranger.id, localGroup.id, 'member')

    for (const person of [stranger, otherLead]) {
      expect((await getGroup(person, 'town-halls'))?.memberContent).toBeNull()
      expect(await listMembers(person, stream.id)).toBeNull()
    }
  })
})

describe('rule 4: a lead reads every membership of their groups', () => {
  it('shows the lead every application, whatever came of it, with what a lead reviews', async () => {
    const applications = await listApplications(lead, stream.id)

    expect(applications).toMatchObject([
      {
        status: 'member',
        applicationText: 'I would like to help',
        user: { name: 'Member', hours: 'from_2_to_5' },
      },
      {
        status: 'pending',
        applicationText: 'Please let me in',
        user: { name: 'Applicant', about: 'About the applicant', zip: '52240', state: 'IA' },
      },
      { status: 'rejected', applicationText: 'Me too', user: { name: 'Rejected' } },
    ])
  })

  it('lets the lead manage the group and see what members see, without being a member', async () => {
    expect(await getGroup(lead, 'town-halls')).toMatchObject({
      canManage: true,
      membership: null,
      memberContent: { instructions: 'Instructions for members' },
    })
    expect(await listMembers(lead, stream.id)).toHaveLength(1)
  })

  it('shows the applications to nobody else: not a member, not another group’s lead', async () => {
    for (const person of [member, applicant, stranger, otherLead]) {
      expect(await listApplications(person, stream.id)).toBeNull()
      expect((await getGroup(person, 'town-halls'))?.canManage).toBe(false)
    }
  })

  it('has nothing for a group that does not exist', async () => {
    expect(await listApplications(lead, 'no-such-id')).toBeNull()
    expect(await listMembers(lead, 'no-such-id')).toBeNull()
  })
})

describe('rule 5: admins read everything', () => {
  it('shows an admin every group’s member content, members and applications', async () => {
    for (const group of [stream, localGroup]) {
      expect(await getGroup(admin, group.slug)).toMatchObject({ canManage: true })
      expect((await getGroup(admin, group.slug))?.memberContent).not.toBeNull()
      expect(await listMembers(admin, group.id)).not.toBeNull()
      expect(await listApplications(admin, group.id)).not.toBeNull()
    }
    expect(await listApplications(admin, stream.id)).toHaveLength(3)
  })

  it('shows an admin every profile', async () => {
    expect(await getProfile(admin, stranger.id)).toMatchObject({ about: 'About the stranger' })
  })
})

describe('rule 6: who reads a profile', () => {
  it('shows a lead’s profile to anyone', async () => {
    expect(await getProfile(stranger, lead.id)).toMatchObject({ name: 'Lead' })
  })

  it('shows a member’s profile to the members of the same group', async () => {
    await createMembership(stranger.id, localGroup.id, 'member')

    expect(await getProfile(stranger, member.id)).toMatchObject({ about: 'About the member' })
    expect(await getProfile(member, stranger.id)).toMatchObject({ about: 'About the stranger' })
  })

  it('shows the lead the profiles of their members and applicants', async () => {
    for (const person of [member, applicant, rejected]) {
      expect(await getProfile(lead, person.id)).toMatchObject({ name: person.name })
    }
  })

  it('shows a profile to nobody else', async () => {
    // Not to a stranger, not to an applicant of the same group, not to the lead of another one.
    expect(await getProfile(stranger, member.id)).toBeNull()
    expect(await getProfile(applicant, member.id)).toBeNull()
    expect(await getProfile(member, applicant.id)).toBeNull()
    expect(await getProfile(otherLead, applicant.id)).toBeNull()
    expect(await getProfile(lead, stranger.id)).toBeNull()
    expect(await getProfile(stranger, 'no-such-id')).toBeNull()
  })

  it('shows the Discord name only to those who have connected Discord themselves', async () => {
    const withDiscord = (person: Person, n: number) =>
      prisma.user.update({
        where: { id: person.id },
        data: { discordUserId: `id-${n}`, discordName: `discord-${n}` },
      })
    await withDiscord(lead, 1)
    const connected = await withDiscord(member, 2)

    expect((await getProfile(connected, lead.id))?.discordName).toBe('discord-1')
    expect((await getProfile(stranger, lead.id))?.discordName).toBeNull()
    expect((await getProfile(admin, lead.id))?.discordName).toBe('discord-1')
    expect((await getProfile(await withDiscord(lead, 1), lead.id))?.discordName).toBe('discord-1')
  })
})

describe('rule 7: anyone signed in joins Quick actions, and nothing else, without an application', () => {
  it('makes them a member of Quick actions at once', async () => {
    const quick = await createGroup({
      kind: 'quick_actions',
      slug: 'quick-actions',
      resources: 'Resources for members',
    })

    expect(await joinQuickActions(stranger, 'quick-actions')).toBe(true)
    expect(await joinQuickActions(stranger, 'quick-actions')).toBe(true)

    expect(await prisma.membership.findMany({ where: { groupId: quick.id } })).toMatchObject([
      { userId: stranger.id, status: 'member' },
    ])
    expect((await getGroup(stranger, 'quick-actions'))?.memberContent).toMatchObject({
      resources: 'Resources for members',
    })
  })

  it('shows nobody who else joined it, and opens nobody’s profile to those who did', async () => {
    const quick = await createGroup({ kind: 'quick_actions', slug: 'quick-actions' })
    await joinQuickActions(stranger, 'quick-actions')
    await joinQuickActions(applicant, 'quick-actions')

    expect(await listMembers(stranger, quick.id)).toBeNull()
    expect(await getProfile(stranger, applicant.id)).toBeNull()
    expect(await getProfile(applicant, stranger.id)).toBeNull()
    // Whoever manages it still sees who is in it.
    expect(await listMembers(admin, quick.id)).toHaveLength(2)
  })

  it('lets nobody into a stream, a local group or a vacancy that way', async () => {
    await createGroup({ kind: 'vacancy', slug: 'media' })

    for (const slug of ['town-halls', 'iowa-city', 'media', 'no-such-group']) {
      expect(await joinQuickActions(stranger, slug)).toBe(false)
    }
    // Not the applicant who waits, and not the one who was rejected, either.
    expect(await joinQuickActions(applicant, 'town-halls')).toBe(false)
    expect(await joinQuickActions(rejected, 'town-halls')).toBe(false)

    expect(await prisma.membership.count({ where: { userId: stranger.id } })).toBe(0)
    expect(await listOwnMemberships(applicant)).toMatchObject([{ status: 'pending' }])
    expect(await listOwnMemberships(rejected)).toMatchObject([{ status: 'rejected' }])
  })
})

describe('rule 8: a member marks their own progress on the steps of their group', () => {
  it('marks a step done for the member, once, and not done again', async () => {
    const [first, second] = (await getGroup(member, 'town-halls'))!.steps

    expect(await setStepDone(member, second.id, true)).toEqual({
      kind: 'stream',
      slug: 'town-halls',
      number: 2,
    })
    await setStepDone(member, second.id, true)
    expect(await prisma.stepProgress.findMany()).toMatchObject([
      { userId: member.id, stepId: second.id },
    ])

    expect(await setStepDone(member, first.id, false)).toMatchObject({ number: 1 })
    expect(await prisma.stepProgress.count()).toBe(1)
    // A double click: both answer, one mark.
    await Promise.all([1, 2, 3, 4].map(() => setStepDone(member, first.id, true)))
    expect(await prisma.stepProgress.count()).toBe(2)
    await setStepDone(member, first.id, false)
    await setStepDone(member, second.id, false)
    expect(await prisma.stepProgress.count()).toBe(0)
  })

  it('changes nothing for whoever is not a member: applicant, rejected, stranger, lead, admin', async () => {
    const [first] = (await getGroup(member, 'town-halls'))!.steps
    await setStepDone(member, first.id, true)

    for (const person of [applicant, rejected, stranger, lead, otherLead, admin]) {
      expect(await setStepDone(person, first.id, true)).toBeNull()
      expect(await setStepDone(person, first.id, false)).toBeNull()
    }

    // The member's own mark is the only one, and still there.
    expect(await prisma.stepProgress.findMany()).toMatchObject([{ userId: member.id }])
  })

  it('has nothing for a step that does not exist', async () => {
    expect(await setStepDone(member, 'no-such-step', true)).toBeNull()
  })
})

describe('rule 9: a person changes their own profile, and of it only what is theirs to change', () => {
  it('saves their name, ZIP code with its state, about text and hours', async () => {
    await updateOwnProfile(stranger, {
      name: 'No Stranger',
      zip: '48104',
      about: 'New text',
      hours: 'over_10',
    })

    expect(await getProfile(stranger, stranger.id)).toMatchObject({
      name: 'No Stranger',
      zip: '48104',
      state: 'MI',
      about: 'New text',
      hours: 'over_10',
    })
  })

  it('leaves alone what it is not given, and everybody else', async () => {
    await updateOwnProfile(applicant, { about: 'Only this' })

    expect(await getProfile(applicant, applicant.id)).toMatchObject({
      name: 'Applicant',
      zip: '52240',
      state: 'IA',
      about: 'Only this',
    })
    expect(await getProfile(admin, member.id)).toMatchObject({ about: 'About the member' })
  })

  it('makes nobody an admin, and gives nobody another address', async () => {
    const sneaky = {
      name: 'Sneaky',
      isAdmin: true,
      email: 'other@example.com',
      emailVerified: true,
    }

    await updateOwnProfile(stranger, sneaky)

    expect(await prisma.user.findUnique({ where: { id: stranger.id } })).toMatchObject({
      name: 'Sneaky',
      isAdmin: false,
      email: stranger.email,
      emailVerified: false,
    })
  })
})
