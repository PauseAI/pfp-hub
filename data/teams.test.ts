import { beforeEach, describe, expect, it } from 'vitest'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import { getManaged, setLead, updateContent, updateSettings } from './manage'
import {
  admitAdmin,
  applyTo,
  decide,
  joinOpen,
  leave,
  listApplications,
  removeMember,
  undoDecision,
} from './memberships'
import type { Person } from './people'
import { prisma } from './prisma'
import { createProject, getProject } from './projects'
import { editsAsMember } from './rules'
import {
  createCommunity,
  getTeam,
  invitedTo,
  listOwnCommunities,
  listTeams,
  requestLocalGroup,
} from './teams'

// One test per rule of teams (data/rules.ts, 39 to 43, and 52; the project ",create hub v2",
// Spec 12, 14 and 15, P 17 to 19), on a small world: a local community in Asheville that its creator
// made and one other is in; a local group in Greenville, which anyone joins with one click as
// a community (since 2026-11-28), and a national team, which one applies to, each with its
// lead; an admin; a neighbor 4 miles from the community who is in nothing; and somebody far
// from every local team.

let admin: Person, creator: Person, member: Person, groupLead: Person, teamLead: Person
let neighbor: Person, far: Person
let community: { id: string; slug: string }, group: { id: string; slug: string }
let comms: { id: string; slug: string }

const slugs = (cards: { slug: string }[]) => cards.map(({ slug }) => slug)
const membership = (person: Person, team: { id: string }) =>
  prisma.membership.findUnique({
    where: { userId_groupId: { userId: person.id, groupId: team.id } },
  })
/** The person's application to a team, accepted by `decider`. */
async function accepted(person: Person, team: { id: string }, decider: Person) {
  await applyTo(person, team.id, 'Please')
  const application = await membership(person, team)
  return decide(decider, application!.id, 'member')
}

beforeEach(async () => {
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  creator = await createPerson({ name: 'Creator', zip: '28804', state: 'NC' })
  member = await createPerson({ name: 'Member', zip: '28787', state: 'NC' })
  groupLead = await createPerson({ name: 'Group Lead', zip: '29609', state: 'SC' })
  teamLead = await createPerson({ name: 'Team Lead', zip: '43215', state: 'OH' })
  neighbor = await createPerson({ name: 'Neighbor', zip: '28806', state: 'NC' })
  far = await createPerson({ name: 'Far', zip: '87102', state: 'NM' })
  community = await createGroup({
    kind: 'local_community',
    byApplication: false,
    name: 'Asheville for a Pause',
    slug: 'asheville',
    place: 'Asheville, NC',
    zip: '28801',
    creatorId: creator.id,
    description: 'For anyone near Asheville.',
    resources: 'Meeting notes',
  })
  await createMembership(creator.id, community.id, 'member')
  await createMembership(member.id, community.id, 'member')
  group = await createGroup({
    kind: 'local_group',
    byApplication: false,
    name: 'Greenville for a Pause',
    slug: 'greenville',
    place: 'Greenville, SC',
    zip: '29609',
    leadId: groupLead.id,
    // Its Discord role and channel from before 2026-11-24 (Spec 17.3).
    discordRoleId: '2222',
    discordChannelId: '222',
  })
  await createMembership(groupLead.id, group.id, 'member')
  comms = await createGroup({
    kind: 'national_team',
    name: 'Comms team',
    slug: 'comms',
    leadId: teamLead.id,
    description: 'What we say in public.',
    resources: 'Style guide',
  })
  await createMembership(teamLead.id, comms.id, 'member')
})

describe('rule 39: a team is managed by its lead; a local community, which has none, by admins alone', () => {
  it('lets each member of a community, its creator too, edit its description and resources alone', async () => {
    for (const person of [creator, member]) {
      // Its Manage opens for them, without its ZIP code, which is where its creator lives.
      expect(await getManaged(person, { slug: 'asheville' })).toMatchObject({
        slug: 'asheville',
        manages: false,
        zip: null,
      })
      expect(await getTeam(person, 'asheville')).toMatchObject({ canEdit: true, canManage: false })
      expect(await updateContent(person, community.id, { description: 'Ours' })).toBe(true)
      expect(await updateContent(person, community.id, { resources: 'Our notes' })).toBe(true)
      // Nothing else of it: its name, its town and ZIP code; no member removed, no setting.
      expect(await updateContent(person, community.id, { name: 'Mine', description: 'x' })).toBe(
        false,
      )
      expect(await updateContent(person, community.id, { place: 'Weaverville, NC' })).toBe(false)
      expect(await updateContent(person, community.id, { zip: '28787' })).toBe(false)
      const other = person === creator ? member : creator
      expect(await removeMember(person, community.id, other.id)).toBe(false)
      expect(await updateSettings(person, community.id, { hidden: true })).toBeNull()
    }
    expect(await prisma.group.findUniqueOrThrow({ where: { id: community.id } })).toMatchObject({
      name: 'Asheville for a Pause',
      place: 'Asheville, NC',
      zip: '28801',
      description: 'Ours',
      resources: 'Our notes',
      hidden: false,
    })
    expect(await membership(member, community)).not.toBeNull()
  })

  it('has admins manage it, and a lead their team', async () => {
    expect(await getManaged(admin, { slug: 'asheville' })).toMatchObject({
      manages: true,
      zip: '28801',
    })
    expect(await getTeam(admin, 'asheville')).toMatchObject({ canEdit: true, canManage: true })
    expect(await updateContent(admin, community.id, { name: 'Asheville area' })).toBe(true)
    expect(await removeMember(admin, community.id, member.id)).toBe(true)
    expect(await getManaged(groupLead, { slug: 'greenville' })).toMatchObject({ manages: true })
    expect((await getTeam(groupLead, 'greenville'))?.canManage).toBe(true)
    expect(await removeMember(groupLead, group.id, groupLead.id)).toBe(false)
  })

  it('lets nobody else edit it: who is no member, who left it, nor its members once it is hidden', async () => {
    for (const person of [groupLead, neighbor]) {
      expect(await getManaged(person, { slug: 'asheville' })).toBeNull()
      expect(await updateContent(person, community.id, { description: 'Mine' })).toBe(false)
      expect((await getTeam(person, 'asheville'))?.canEdit).toBe(false)
    }
    expect(await leave(creator, 'asheville', 'member')).toMatchObject({ slug: 'asheville' })
    expect(await getManaged(creator, { slug: 'asheville' })).toBeNull()
    expect(await updateContent(creator, community.id, { description: 'Mine' })).toBe(false)
    await updateSettings(admin, community.id, { hidden: true })
    expect(await getManaged(member, { slug: 'asheville' })).toBeNull()
    expect(await updateContent(member, community.id, { description: 'Mine' })).toBe(false)
    // Who created a local group or a national team manages nothing by that.
    await prisma.group.updateMany({
      where: { id: { in: [group.id, comms.id] } },
      data: { creatorId: creator.id },
    })
    for (const slug of ['greenville', 'comms']) {
      expect(await getManaged(creator, { slug })).toBeNull()
      expect((await getTeam(creator, slug))?.canEdit).toBe(false)
    }
  })

  it('counts as one who edits a community only its member in the hub, while it shows: of no other team, and not while a row of theirs is no membership', async () => {
    // The rule as a team's page asks it, for its Manage button (`canEdit`).
    const shown = { kind: 'local_community', hidden: false } as const
    expect(editsAsMember(member, shown, 'member')).toBe(true)
    expect(editsAsMember(member, shown, null)).toBe(false)
    expect(editsAsMember(member, shown, 'pending')).toBe(false)
    expect(editsAsMember(member, { ...shown, hidden: true }, 'member')).toBe(false)
    expect(editsAsMember({ ...member, standing: 'invited' }, shown, 'member')).toBe(false)
    for (const kind of ['local_group', 'national_team', 'collab'] as const) {
      expect(editsAsMember(member, { kind, hidden: false }, 'member')).toBe(false)
    }
    // A member of a local group or a national team who does not manage it has no Manage.
    await createMembership(member.id, group.id, 'member')
    await createMembership(member.id, comms.id, 'member')
    for (const slug of ['greenville', 'comms']) {
      expect((await getTeam(member, slug))?.canEdit).toBe(false)
      expect(await getManaged(member, { slug })).toBeNull()
    }
    // Nobody applies to a community: were there a row of somebody's that is no membership, it
    // would edit nothing.
    for (const status of ['pending', 'rejected'] as const) {
      const person = await createPerson({ name: status })
      await createMembership(person.id, community.id, status)
      expect(await getManaged(person, { slug: 'asheville' })).toBeNull()
      expect(await updateContent(person, community.id, { description: 'Mine' })).toBe(false)
    }
  })

  it('has a community that became a local group managed by its lead alone', async () => {
    await prisma.group.update({
      where: { id: community.id },
      data: { kind: 'local_group', leadId: member.id },
    })
    expect(await getManaged(creator, { slug: 'asheville' })).toBeNull()
    expect(await getManaged(member, { slug: 'asheville' })).not.toBeNull()
    expect((await getTeam(member, 'asheville'))?.role).toBe('lead')
  })

  it('makes a community’s creator no lead: they leave like any member, and no project of it is theirs', async () => {
    expect(await getTeam(creator, 'asheville')).toMatchObject({ role: 'member', leave: 'member' })
    const project = await createGroup({ kind: 'collab', listed: false, teamId: community.id })
    await prisma.group.update({ where: { id: project.id }, data: { creatorId: member.id } })
    expect((await getProject(creator, project.slug))?.canManage).toBe(false)
    expect(await leave(creator, 'asheville', 'member')).toMatchObject({ slug: 'asheville' })
    expect((await getTeam(creator, 'asheville'))?.role).toBeNull()
    // A group's lead hands it over first (rule 21).
    expect(await getTeam(groupLead, 'greenville')).toMatchObject({ role: 'lead', leave: 'lead' })
    expect(await leave(groupLead, 'greenville', 'member')).toBeNull()
  })
})

describe('rule 40: anyone in the hub reads a team’s page, and its members what is theirs', () => {
  it('shows its description, lead and size, and who is in it by what they are there', async () => {
    await joinOpen(neighbor, 'greenville')
    await createMembership(member.id, group.id, 'member')
    expect(await getTeam(far, 'greenville')).toMatchObject({
      kind: 'local_group',
      name: 'Greenville for a Pause',
      place: 'Greenville, SC',
      lead: { id: groupLead.id, name: 'Group Lead' },
      size: 3,
      role: null,
      way: 'join',
      leave: null,
      canManage: false,
      waiting: null,
      members: [
        { id: groupLead.id, name: 'Group Lead', role: 'lead' },
        { id: member.id, name: 'Member', role: 'member' },
        { id: neighbor.id, name: 'Neighbor', role: 'member' },
      ],
    })
    // A national team is applied to; whoever it accepts stands among its trial team members.
    await accepted(member, comms, teamLead)
    expect(await getTeam(far, 'comms')).toMatchObject({
      kind: 'national_team',
      way: 'apply',
      members: [
        { id: teamLead.id, name: 'Team Lead', role: 'lead' },
        { id: member.id, name: 'Member', role: 'trial' },
      ],
    })
    expect(await getTeam(far, 'asheville')).toMatchObject({
      lead: null,
      size: 2,
      way: 'join',
      description: 'For anyone near Asheville.',
    })
    expect(await getTeam(far, 'no-such-team')).toBeNull()
    // A project and the vacancy are no teams.
    const quest = await createGroup({ kind: 'quest', slug: 'a-quest' })
    expect(await getTeam(far, quest.slug)).toBeNull()
  })

  it('keeps its resources and its Discord channel for whoever is in it', async () => {
    for (const person of [neighbor, far, groupLead]) {
      expect(await getTeam(person, 'asheville')).toMatchObject({ resources: null, discord: null })
    }
    // Spec 17.3: a local group made since 2026-11-24 has no channel; one from before keeps its.
    for (const person of [creator, member]) {
      expect(await getTeam(person, 'asheville')).toMatchObject({
        resources: 'Meeting notes',
        discord: null,
      })
    }
    expect(await getTeam(groupLead, 'greenville')).toMatchObject({ discord: { channelId: '222' } })
    // An application that waits opens nothing; an admin reads the resources, as in Manage.
    await applyTo(neighbor, comms.id, 'Please')
    expect(await getTeam(neighbor, 'comms')).toMatchObject({
      role: 'applied',
      resources: null,
      discord: null,
      leave: null,
      way: null,
    })
    expect(await getTeam(admin, 'asheville')).toMatchObject({
      resources: 'Meeting notes',
      discord: null,
    })
  })

  it('shows who of its members is outside the hub to the team’s own people alone', async () => {
    const invited = await createPerson({ name: 'Invited', standing: 'invited' })
    await createMembership(invited.id, group.id, 'member')
    const names = async (person: Person) =>
      (await getTeam(person, 'greenville'))!.members.map(({ name }) => name)
    expect(await names(far)).toEqual(['Group Lead'])
    expect(await names(groupLead)).toEqual(['Group Lead', 'Invited'])
    expect(await names(admin)).toEqual(['Group Lead', 'Invited'])
    expect((await getTeam(far, 'greenville'))?.size).toBe(2)
  })

  it('lists your teams, the local teams near you, all of them, and the national ones', async () => {
    await applyTo(creator, comms.id, 'Please')
    expect(await listTeams(creator)).toMatchObject({
      yours: [
        { slug: 'asheville', role: 'member' },
        { slug: 'comms', role: 'applied' },
      ],
      // Greenville is 50 miles and more from North Asheville.
      nearby: [],
      local: [{ slug: 'asheville' }, { slug: 'greenville' }],
      national: [],
      inLocal: true,
    })
    const near = await listTeams(neighbor)
    // Both are within 50 miles of West Asheville: the nearest first.
    expect(near).toMatchObject({
      yours: [],
      nearby: [
        { slug: 'asheville', kind: 'local_community', way: 'join', size: 2 },
        { slug: 'greenville', kind: 'local_group', way: 'join' },
      ],
      national: [{ slug: 'comms', way: 'apply', lead: { name: 'Team Lead' } }],
      inLocal: false,
    })
    expect(Math.round(near.nearby[0].miles!)).toBe(4)
    expect(Math.round(near.nearby[1].miles!)).toBe(47)
    expect(slugs(near.local)).toEqual(['asheville', 'greenville'])
    expect(near.national[0].miles).toBeNull()
    expect(await listTeams(far)).toMatchObject({ nearby: [], inLocal: false })
    expect(slugs((await listTeams(groupLead)).local)).toEqual(['greenville', 'asheville'])
    expect(await listTeams(groupLead)).toMatchObject({
      yours: [{ slug: 'greenville', role: 'lead', waiting: 0 }],
      inLocal: true,
    })
  })

  it('names no team twice: one a person waits on is theirs, and no longer one to join', async () => {
    await applyTo(groupLead, comms.id, 'Please')
    await applyTo(far, comms.id, 'Please')
    const lists = await listTeams(far)
    expect(slugs(lists.yours)).toEqual(['comms'])
    expect(slugs(lists.national)).toEqual([])
    expect(lists.inLocal).toBe(false)
    expect(slugs((await listTeams(groupLead)).national)).toEqual([])
    // A rejected applicant has no part in it: it is one to join again.
    const application = await membership(far, comms)
    await decide(teamLead, application!.id, 'rejected')
    expect(slugs((await listTeams(far)).yours)).toEqual([])
    expect(slugs((await listTeams(far)).national)).toEqual(['comms'])
    expect((await getTeam(far, 'comms'))?.way).toBe('apply')
  })

  it('leaves a hidden team out for whoever does not manage it, and it takes nobody', async () => {
    await updateSettings(admin, community.id, { hidden: true })
    // Its members too, its creator among them, who manages it no more than they (rule 39).
    for (const person of [creator, member, neighbor]) {
      expect(await getTeam(person, 'asheville')).toBeNull()
      expect(slugs((await listTeams(person)).local)).toEqual(['greenville'])
    }
    expect(await getTeam(admin, 'asheville')).toMatchObject({ hidden: true, way: null })
    // Whoever manages it finds it among all local teams, and nobody among those to join.
    const lists = await listTeams({ ...admin, zip: '28806' })
    expect(slugs(lists.local)).toEqual(['asheville', 'greenville'])
    expect(slugs(lists.nearby)).toEqual(['greenville'])
    expect(await joinOpen(neighbor, 'asheville')).toBeNull()
  })
})

describe('rule 41: whoever is accepted into a team from an application is a trial team member', () => {
  it('makes a trial team member of an accepted applicant, with a member’s rights', async () => {
    expect(await accepted(neighbor, comms, teamLead)).toMatchObject({ status: 'member' })
    expect(await membership(neighbor, comms)).toMatchObject({ status: 'member', trial: true })
    expect(await getTeam(neighbor, 'comms')).toMatchObject({
      role: 'trial',
      leave: 'member',
      resources: 'Style guide',
    })
    // A team's project is theirs to create and to join (rules 32 and 33).
    const project = await createProject(neighbor, {
      name: 'Op-eds',
      kind: 'collab',
      description: '',
      byApplication: false,
      questions: '',
      list: false,
      template: null,
      team: 'comms',
    })
    expect(project).not.toBeNull()
    expect(await leave(neighbor, 'comms', 'member')).toMatchObject({ slug: 'comms' })
  })

  it('makes a team member at once of whoever joins a local group, is named lead, or joins as an admin', async () => {
    expect(await joinOpen(neighbor, 'asheville')).toMatchObject({ slug: 'asheville' })
    expect(await getTeam(neighbor, 'asheville')).toMatchObject({ role: 'member' })
    // An established one too, since 2026-11-28: with what is its members', and nobody applies.
    expect(await applyTo(far, group.id, 'Please')).toBeNull()
    expect(await joinOpen(far, 'greenville')).toMatchObject({ slug: 'greenville' })
    expect(await membership(far, group)).toMatchObject({ status: 'member', trial: false })
    expect(await getTeam(far, 'greenville')).toMatchObject({
      role: 'member',
      leave: 'member',
      discord: { channelId: '222' },
    })
    expect((await listTeams(far)).inLocal).toBe(true)
    // An admin joins it as anyone does; a national team at once, without an application.
    expect(await admitAdmin(admin, 'greenville')).toBeNull()
    expect(await admitAdmin(admin, 'comms')).toMatchObject({ slug: 'comms' })
    expect(await getTeam(admin, 'comms')).toMatchObject({ role: 'member' })
    // A trial team member who is made lead is one no more.
    await accepted(far, comms, teamLead)
    expect(await setLead(admin, comms.id, far.id)).toBe(true)
    expect(await membership(far, comms)).toMatchObject({ status: 'member', trial: false })
    expect((await getTeam(far, 'comms'))?.role).toBe('lead')
    expect((await getTeam(teamLead, 'comms'))?.role).toBe('member')
  })

  it('ends the trial with the membership: an Undo makes the application wait again', async () => {
    await accepted(neighbor, comms, teamLead)
    const application = await membership(neighbor, comms)
    expect(await undoDecision(teamLead, application!.id)).toMatchObject({ slug: 'comms' })
    expect(await membership(neighbor, comms)).toMatchObject({ status: 'pending', trial: false })
    expect((await getTeam(neighbor, 'comms'))?.role).toBe('applied')
  })

  it('has no trial in a project: whoever is accepted into one is a member', async () => {
    const project = await createGroup({ kind: 'collab', byApplication: true, leadId: teamLead.id })
    await applyTo(neighbor, project.id, 'Please')
    const [application] = (await listApplications(teamLead, project.id))!
    await decide(teamLead, application.id, 'member')
    expect(await membership(neighbor, project)).toMatchObject({ status: 'member', trial: false })
  })
})

describe('rule 42: whoever is in no local team creates a local community', () => {
  it('makes it at its town’s address, at its town’s ZIP code, with them as its creator and a member', async () => {
    const made = await createCommunity(far, { town: 'Albuquerque', description: 'Hello' })
    expect(made).toMatchObject({ kind: 'local_community', slug: 'albuquerque' })
    expect(await prisma.group.findUnique({ where: { id: made!.id } })).toMatchObject({
      name: 'Albuquerque for a Pause',
      byApplication: false,
      place: 'Albuquerque, NM',
      // The ZIP code nearest the town's point (lib/places.ts; since 2026-11-29), not theirs.
      zip: '87101',
      creatorId: far.id,
      leadId: null,
      description: 'Hello',
      hidden: false,
    })
    expect(await getTeam(far, 'albuquerque')).toMatchObject({
      role: 'member',
      canManage: false,
      canEdit: true,
      size: 1,
      becoming: 'open',
    })
    expect((await listTeams(far)).inLocal).toBe(true)
    // Anybody joins it with one click (rule 7).
    expect((await getTeam(teamLead, 'albuquerque'))?.way).toBe('join')
    expect(await joinOpen(teamLead, 'albuquerque')).toMatchObject({ slug: 'albuquerque' })
  })

  it('gives a second one of a town the next address, and makes one of a form sent twice', async () => {
    const first = await createCommunity(neighbor, { town: 'Asheville', description: '' })
    expect(first).toMatchObject({ slug: 'asheville-2', created: true })
    // The second is not new: the action tells the admins of the first alone (Spec 19).
    expect(await createCommunity(neighbor, { town: 'Asheville', description: '' })).toEqual({
      ...first,
      created: false,
    })
    // No community takes an address the hub keeps for its own pages.
    expect((await createCommunity(far, { town: 'New', description: '' }))?.slug).toBe('new-2')
    expect(await prisma.group.count({ where: { kind: 'local_community' } })).toBe(3)
  })

  it('lets nobody create a second: not a member or the lead of a local team, on trial or not', async () => {
    await joinOpen(neighbor, 'greenville')
    // A trial team member of a local group, accepted before it was joined with one click.
    await prisma.membership.create({
      data: { userId: far.id, groupId: group.id, status: 'member', trial: true },
    })
    for (const person of [creator, member, groupLead, neighbor, far]) {
      expect(await createCommunity(person, { town: 'Weaverville', description: '' })).toBeNull()
    }
    expect(await prisma.group.count({ where: { kind: 'local_community' } })).toBe(1)
    // Whoever waits on a national team, or is in one, is in no local team.
    await applyTo(member, comms.id, 'Please')
    await leave(member, 'asheville', 'member')
    expect(
      await createCommunity(member, { town: 'Black Mountain', description: '' }),
    ).not.toBeNull()
    expect(await createCommunity(teamLead, { town: 'Columbus', description: '' })).not.toBeNull()
  })

  it('places it in the state they pick, at their own ZIP code where the Census has no such town (since 2026-11-29)', async () => {
    // Someone in Hoboken, NJ, who starts a group across the river.
    const across = await createPerson({ name: 'Across', zip: '07030', state: 'NJ' })
    const city = await createCommunity(across, {
      town: 'New York City',
      state: 'NY',
      description: '',
    })
    expect(await prisma.group.findUnique({ where: { id: city!.id } })).toMatchObject({
      place: 'New York City, NY',
      zip: '11213',
    })
    // No Census place: a borough. Their own ZIP code, in the state they picked.
    const borough = await createPerson({ name: 'Borough', zip: '07030', state: 'NJ' })
    const brooklyn = await createCommunity(borough, {
      town: 'Brooklyn',
      state: 'NY',
      description: '',
    })
    expect(await prisma.group.findUnique({ where: { id: brooklyn!.id } })).toMatchObject({
      place: 'Brooklyn, NY',
      zip: '07030',
    })
    // Without a ZIP code of their own, the town's alone.
    const nowhere = await createPerson({ name: 'Nowhere', zip: null, state: null })
    const boise = await createCommunity(nowhere, { town: 'Boise', state: 'ID', description: '' })
    expect(await prisma.group.findUnique({ where: { id: boise!.id } })).toMatchObject({
      place: 'Boise, ID',
      zip: expect.stringMatching(/^837/),
    })
  })

  it('lets nobody create one who is not in the hub', async () => {
    const outside = await createPerson({ standing: 'applied', zip: '87102', state: 'NM' })
    expect(await createCommunity(outside, { town: 'Albuquerque', description: '' })).toBeNull()
    expect(await prisma.group.count({ where: { kind: 'local_community' } })).toBe(1)
  })
})

describe('rule 43: a member of a local community asks that it become a local group', () => {
  const request = () =>
    prisma.request.findUnique({
      where: { kind_groupId: { kind: 'local_group', groupId: community.id } },
    })

  it('makes a request that waits, naming one of its members to lead and what it has done', async () => {
    expect((await getTeam(member, 'asheville'))?.becoming).toBe('open')
    expect(await requestLocalGroup(member, 'asheville', creator.id, 'A movie night')).toBe(true)
    expect(await request()).toMatchObject({
      status: 'pending',
      senderId: member.id,
      leadId: creator.id,
      text: 'A movie night',
      userId: null,
    })
    for (const person of [member, creator]) {
      expect((await getTeam(person, 'asheville'))?.becoming).toBe('waiting')
    }
    // One at a time; and to whoever is not in it, the page says nothing of it.
    expect(await requestLocalGroup(creator, 'asheville', creator.id, 'Again')).toBe(false)
    expect((await request())?.text).toBe('A movie night')
    expect((await getTeam(neighbor, 'asheville'))?.becoming).toBeNull()
  })

  it('is sent again after a refusal, in the same row', async () => {
    await requestLocalGroup(member, 'asheville', creator.id, 'A movie night')
    const first = await request()
    await prisma.request.update({
      where: { id: first!.id },
      data: { status: 'rejected', decidedAt: new Date(), decidedById: admin.id },
    })
    expect((await getTeam(member, 'asheville'))?.becoming).toBe('open')
    expect(await requestLocalGroup(creator, 'asheville', member.id, 'Two tables')).toBe(true)
    expect(await request()).toMatchObject({
      id: first!.id,
      status: 'pending',
      senderId: creator.id,
      leadId: member.id,
      text: 'Two tables',
      decidedAt: null,
      decidedById: null,
    })
    expect(await prisma.request.count()).toBe(1)
  })

  it('takes none from whoever is no member, nor one that names a lead who is none', async () => {
    const invited = await createPerson({ name: 'Invited', standing: 'invited' })
    await createMembership(invited.id, community.id, 'member')
    expect(await requestLocalGroup(neighbor, 'asheville', creator.id, 'Mine')).toBe(false)
    expect(await requestLocalGroup(admin, 'asheville', creator.id, 'Mine')).toBe(false)
    expect(await requestLocalGroup(member, 'asheville', neighbor.id, 'Mine')).toBe(false)
    // Whoever would lead is in the hub.
    expect(await requestLocalGroup(member, 'asheville', invited.id, 'Mine')).toBe(false)
    expect(await requestLocalGroup(member, 'no-such-team', member.id, 'Mine')).toBe(false)
    // A local group is one already.
    expect(await requestLocalGroup(groupLead, 'greenville', groupLead.id, 'Mine')).toBe(false)
    expect((await getTeam(groupLead, 'greenville'))?.becoming).toBeNull()
    // A hidden community takes no application (rule 14), this one neither.
    await prisma.group.update({ where: { id: community.id }, data: { hidden: true } })
    expect(await requestLocalGroup(member, 'asheville', creator.id, 'Mine')).toBe(false)
    expect(await prisma.request.count()).toBe(0)
  })
})

describe('rule 12: an application to lead a local group may name a local community of the person’s', () => {
  it('offers the communities the person is a member of, and none that is hidden or another’s', async () => {
    const boise = await createGroup({
      kind: 'local_community',
      byApplication: false,
      name: 'Boise for a Pause',
      slug: 'boise',
    })
    await createMembership(member.id, boise.id, 'member')
    expect(await listOwnCommunities(member)).toEqual([
      { id: community.id, name: 'Asheville for a Pause' },
      { id: boise.id, name: 'Boise for a Pause' },
    ])
    expect(await listOwnCommunities(creator)).toEqual([
      { id: community.id, name: 'Asheville for a Pause' },
    ])
    // A local group, a national team and a community one is not in are none of them.
    for (const person of [groupLead, teamLead, neighbor]) {
      expect(await listOwnCommunities(person)).toEqual([])
    }
    await prisma.group.update({ where: { id: boise.id }, data: { hidden: true } })
    expect(await listOwnCommunities(member)).toHaveLength(1)
    const outside = await createPerson({ name: 'Outside', standing: 'invited' })
    await createMembership(outside.id, community.id, 'member')
    expect(await listOwnCommunities(outside)).toEqual([])
  })
})

describe('rule 52: a team’s invite link offers it once in the hub, as its page does, and lets nobody in (since 2026-11-29)', () => {
  it('is for whoever is in a team that is not hidden, and for every admin', async () => {
    expect((await getTeam(creator, 'asheville'))?.invites).toBe(true)
    expect((await getTeam(groupLead, 'greenville'))?.invites).toBe(true)
    // A national team's too, a trial team member's as well (41).
    expect((await getTeam(teamLead, 'comms'))?.invites).toBe(true)
    await accepted(member, comms, teamLead)
    expect(await getTeam(member, 'comms')).toMatchObject({ role: 'trial', invites: true })
    // Every admin's, in it or not.
    expect((await getTeam(admin, 'greenville'))?.invites).toBe(true)
    expect((await getTeam(admin, 'comms'))?.invites).toBe(true)
    // Not for whoever is not in it, nor for whoever waits on their application.
    expect((await getTeam(neighbor, 'asheville'))?.invites).toBe(false)
    await applyTo(far, comms.id, 'Please')
    expect((await getTeam(far, 'comms'))?.invites).toBe(false)
    // A hidden one nobody gets into: none, also for its lead and an admin, who still see it.
    await prisma.group.update({ where: { id: group.id }, data: { hidden: true } })
    expect((await getTeam(groupLead, 'greenville'))?.invites).toBe(false)
    expect((await getTeam(admin, 'greenville'))?.invites).toBe(false)
  })

  it('offers the team, with the way in its page offers, to whoever is in the hub and has no part in it', async () => {
    expect(await invitedTo(neighbor, 'asheville')).toEqual({
      kind: 'local_community',
      name: 'Asheville for a Pause',
      slug: 'asheville',
      way: 'join',
    })
    expect(await invitedTo(far, 'greenville')).toMatchObject({ kind: 'local_group', way: 'join' })
    expect(await invitedTo(admin, 'greenville')).toMatchObject({ way: 'join' })
    // A national team with its application, and to an admin with their Join (17).
    expect(await invitedTo(neighbor, 'comms')).toEqual({
      kind: 'national_team',
      name: 'Comms team',
      slug: 'comms',
      way: 'apply',
    })
    expect(await invitedTo(admin, 'comms')).toMatchObject({ way: 'admin' })
    // Joined, it is offered no more, nor to its members and its lead, nor while an application waits.
    expect(await joinOpen(neighbor, 'asheville')).not.toBeNull()
    expect(await invitedTo(neighbor, 'asheville')).toBeNull()
    expect(await invitedTo(member, 'asheville')).toBeNull()
    expect(await invitedTo(groupLead, 'greenville')).toBeNull()
    await prisma.membership.deleteMany({ where: { userId: groupLead.id } })
    expect(await invitedTo(groupLead, 'greenville')).toBeNull()
    expect(await invitedTo(teamLead, 'comms')).toBeNull()
    await applyTo(neighbor, comms.id, 'Please')
    expect(await invitedTo(neighbor, 'comms')).toBeNull()
    // Rejected, they may apply again on its page, and so from the link.
    const application = await membership(neighbor, comms)
    expect(await decide(teamLead, application!.id, 'rejected')).not.toBeNull()
    expect(await invitedTo(neighbor, 'comms')).toMatchObject({ way: 'apply' })
  })

  it('offers nothing hidden, no project, and nothing to whoever is outside the hub', async () => {
    expect(await invitedTo(neighbor, 'no-such-group')).toBeNull()
    // A project's "Invite people" is its page's address (Spec 14.3).
    await createGroup({ kind: 'collab', byApplication: false, slug: 'flyers' })
    expect(await invitedTo(neighbor, 'flyers')).toBeNull()
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      expect(await invitedTo(await createPerson({ standing }), 'asheville')).toBeNull()
      expect(await invitedTo(await createPerson({ standing }), 'comms')).toBeNull()
    }
    await prisma.group.update({ where: { id: group.id }, data: { hidden: true } })
    expect(await invitedTo(neighbor, 'greenville')).toBeNull()
    expect(await invitedTo(admin, 'greenville')).toBeNull()
  })
})
