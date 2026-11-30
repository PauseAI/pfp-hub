import { readFileSync, readdirSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import { historyNaming } from '@/test/history'
import { changedSince, listen, personTopic, resetLive } from '@/lib/live'
import { deleteOwnAccount, deletePersonRow, ownAccount } from './deletion'
import { takeOut } from './hub'
import { removeGroup, updateSettings } from './manage'
import { joinOpen, leave, removeMember } from './memberships'
import * as messaging from './messages'
import {
  getChannel,
  getDm,
  LIMITS,
  listConversations,
  listWatched,
  markRead,
  NEWEST,
  noteSwitch,
  sendDm,
  sendMessage,
  type ConversationList,
} from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { endProject, reopenProject } from './projects'
import { hasMessaging } from './rules'

// One test per rule of messaging (data/rules.ts, 55 to 57; the vault's project ",implement
// messaging in the hub", Spec 3 to 7, 12 to 14 and 34, with what Spec 6 and 27 ask of its
// tables), on a small world: a local group with its lead and a member; a project of that
// group, which its creator and a manager manage; a quest that anybody joins; an admin, who is
// in none of them; and a stranger, who is in the hub and in nothing. Everyone of them is a
// member of what they are in since an hour ago.

let admin: Person, lead: Person, member: Person, creator: Person, manager: Person, stranger: Person
let team: { id: string; slug: string }, project: { id: string; slug: string }
let quest: { id: string; slug: string }

const fresh = (person: Person) => prisma.user.findUniqueOrThrow({ where: { id: person.id } })
const rowsOf = (list: ConversationList | null) =>
  list ? [...list.teams, ...list.projects, ...list.dms] : []
/** The channels of the person's list, teams' then projects', each by name. */
const channelsOf = async (person: Person) => {
  const list = await listConversations(person)
  return list && [...list.teams, ...list.projects]
}
const names = (rows: { name: string }[] | null) => rows?.map(({ name }) => name) ?? null
const texts = async (person: Person, id: string) =>
  (await getChannel(person, id))?.messages.map(({ text }) => text) ?? null
const dmTexts = async (person: Person, other: Person) =>
  (await getDm(person, other.id))?.messages.map(({ text }) => text) ?? null
/** How much of each conversation of the person's list is unread, by its name. */
const unread = async (person: Person) =>
  Object.fromEntries(rowsOf(await listConversations(person)).map((row) => [row.name, row.unread]))

/** A message as the database has it, written `seconds` ago: the order of a channel is by then. */
async function wrote(person: Person, groupId: string, text: string, seconds = 0) {
  const conversation = await prisma.conversation.upsert({
    where: { groupId },
    create: { groupId },
    update: {},
  })
  return prisma.message.create({
    data: {
      conversationId: conversation.id,
      authorId: person.id,
      text,
      createdAt: secondsAgo(seconds),
    },
  })
}

/** A DM's message as the database has it, written `seconds` ago. */
async function wroteTo(person: Person, other: Person, text: string, seconds = 0) {
  const [firstId, secondId] = [person.id, other.id].sort()
  const conversation = await prisma.conversation.upsert({
    where: { firstId_secondId: { firstId, secondId } },
    create: { firstId, secondId },
    update: {},
  })
  return prisma.message.create({
    data: {
      conversationId: conversation.id,
      authorId: person.id,
      text,
      createdAt: secondsAgo(seconds),
    },
  })
}

beforeEach(async () => {
  resetLive()
  admin = await createPerson({ name: 'Admin', isAdmin: true })
  lead = await createPerson({ name: 'Lead' })
  member = await createPerson({ name: 'Member' })
  creator = await createPerson({ name: 'Creator' })
  manager = await createPerson({ name: 'Manager' })
  stranger = await createPerson({ name: 'Stranger' })
  team = await createGroup({
    kind: 'local_group',
    byApplication: false,
    name: 'Asheville',
    slug: 'asheville',
    leadId: lead.id,
  })
  project = await createGroup({
    kind: 'collab',
    byApplication: false,
    listed: false,
    name: 'Movie night',
    slug: 'movie-night',
    teamId: team.id,
    creatorId: creator.id,
  })
  quest = await createGroup({ kind: 'quest', byApplication: false, name: 'Calls', slug: 'calls' })
  const since = secondsAgo(3600)
  for (const person of [lead, member, creator, manager]) {
    await createMembership(person.id, team.id, 'member', null, since)
  }
  for (const person of [member, creator, manager]) {
    await createMembership(person.id, project.id, 'member', null, since)
  }
  await prisma.manager.create({ data: { userId: manager.id, groupId: project.id } })
  await createMembership(member.id, quest.id, 'member', null, since)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('rule 55: messaging is for whoever is in the hub and has it by its switch', () => {
  /** What messaging gives a member of the team's channel, in which the lead wrote. */
  async function has(person: Person) {
    const [list, channel, watched, dm] = await Promise.all([
      listConversations(person),
      getChannel(person, team.id),
      listWatched(person, team.id),
      getDm(person, stranger.id),
    ])
    const sent = await sendMessage(person, team.id, 'Mine')
    await prisma.message.deleteMany({ where: { text: 'Mine' } })
    const all = rowsOf(list).length > 0 && channel !== null && watched !== null && sent === 'sent'
    const none =
      list === null && channel === null && watched === null && dm === null && sent === null
    expect(all || none, 'has some of it').toBe(true)
    expect(hasMessaging(person)).toBe(all)
    return all
  }

  it('gives it to nobody while it is off: no admin, no lead, no member', async () => {
    vi.stubEnv('MESSAGING', 'off')
    await wrote(lead, team.id, 'Before')
    for (const person of [lead, member]) expect(await has(person)).toBe(false)
    // An admin is in none of the channels: they would open one at its address.
    expect(await getChannel(admin, team.id)).toBeNull()
    expect(await sendMessage(admin, team.id, 'Mine')).toBeNull()
    expect(await sendDm(admin, member.id, 'Mine')).toBeNull()
    expect(hasMessaging(admin)).toBe(false)
    expect(await prisma.message.count()).toBe(1)
  })

  it('gives it at some to the admins and to the accounts it names, by their addresses', async () => {
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', ` ${member.email.toUpperCase()} , nobody@example.com,`)
    expect(await has(member)).toBe(true)
    expect(await has(lead)).toBe(false)
    expect(hasMessaging(admin)).toBe(true)
    expect(await texts(admin, team.id)).toEqual([])
    // An admin who is in a channel has it in their list.
    await createMembership(admin.id, team.id, 'member')
    expect(await has(admin)).toBe(true)
    // Nobody counts as being in a channel who has no messaging: of its five, these two.
    expect((await getChannel(member, team.id))?.people).toBe(2)
    vi.stubEnv('MESSAGING_FOR', '')
    expect(await has(member)).toBe(false)
  })

  it('gives it at everyone to whoever is in the hub, on trial or not, and to nobody outside it', async () => {
    vi.stubEnv('MESSAGING', 'everyone')
    expect(await has(member)).toBe(true)
    await prisma.user.update({ where: { id: lead.id }, data: { standing: 'trial' } })
    expect(await has(await fresh(lead))).toBe(true)
    expect((await getChannel(member, team.id))?.people).toBe(4)
    for (const standing of ['signed_up', 'invited', 'applied'] as const) {
      await prisma.user.update({ where: { id: member.id }, data: { standing, isAdmin: true } })
      expect(await has(await fresh(member)), standing).toBe(false)
    }
    // Named to the switch, and outside the hub all the same.
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    expect(await has(await fresh(member))).toBe(false)
    // Whoever is outside the hub is counted in no channel either.
    vi.stubEnv('MESSAGING', 'everyone')
    expect((await getChannel(lead, team.id))?.people).toBe(3)
  })

  it('is off in production until it is set, on for everyone anywhere else, and off for anything it does not know', async () => {
    vi.stubEnv('MESSAGING', '')
    expect(hasMessaging(member)).toBe(true)
    vi.stubEnv('NODE_ENV', 'production')
    expect(hasMessaging(member)).toBe(false)
    expect(hasMessaging(admin)).toBe(false)
    vi.stubEnv('MESSAGING', 'everyone')
    expect(hasMessaging(member)).toBe(true)
    for (const unknown of ['on', 'true', 'Everyone', 'some ']) {
      vi.stubEnv('MESSAGING', unknown)
      vi.stubEnv('MESSAGING_FOR', member.email)
      expect(hasMessaging(member), unknown).toBe(false)
      expect(hasMessaging(admin), unknown).toBe(false)
    }
  })
})

describe('rule 56: a team and a project have a channel, for whoever is in it or manages it', () => {
  it('gives a channel to a team and to a project, and none to a template, a vacancy or a quest nobody joins', async () => {
    expect(await texts(lead, team.id)).toEqual([])
    expect(await texts(creator, project.id)).toEqual([])
    expect(await texts(member, quest.id)).toEqual([])
    const without = [
      await createGroup({ kind: 'collab', template: true, creatorId: admin.id }),
      await createGroup({ kind: 'vacancy' }),
      await createGroup({ kind: 'quest', byApplication: false, enrolls: 'everyone' }),
      await createGroup({ kind: 'quest', byApplication: false, enrolls: 'communities' }),
    ]
    for (const group of without) {
      // Not for an admin, who manages everything, nor for somebody with a row in it.
      await createMembership(member.id, group.id, 'member')
      for (const person of [admin, member]) {
        expect(await getChannel(person, group.id)).toBeNull()
        expect(await sendMessage(person, group.id, 'Hello')).toBeNull()
        expect(await listWatched(person, group.id)).not.toContain(group.id)
      }
    }
    expect(names(await channelsOf(member))).toEqual(['Asheville', 'Calls', 'Movie night'])
    expect(await prisma.conversation.count()).toBe(0)
    expect(await getChannel(member, 'no-such-group')).toBeNull()
  })

  it('is read and written in by its members, its lead and whoever manages it, and by nobody else', async () => {
    // The team's: its lead, its members, and admins, who manage everything.
    for (const person of [lead, member, creator, admin]) {
      expect(await sendMessage(person, team.id, `From ${person.name}`), person.name).toBe('sent')
    }
    expect(await texts(member, team.id)).toHaveLength(4)
    expect(await texts(stranger, team.id)).toBeNull()
    expect(await sendMessage(stranger, team.id, 'Let me in')).toBeNull()
    // The project's: its members; its creator and its manager; its team's lead, who is not in it.
    for (const person of [member, creator, manager, lead, admin]) {
      expect(await sendMessage(person, project.id, `From ${person.name}`), person.name).toBe('sent')
      expect(await texts(person, project.id), person.name).not.toBeNull()
    }
    expect(await texts(stranger, project.id)).toBeNull()
    // Nor whoever only waits on it or was rejected, nor a lead of another group.
    const other = await createGroup({ kind: 'national_team', leadId: stranger.id })
    await createMembership(stranger.id, other.id, 'member')
    for (const status of ['pending', 'rejected'] as const) {
      const membership = await createMembership(stranger.id, team.id, status)
      expect(await texts(stranger, team.id), status).toBeNull()
      expect(await sendMessage(stranger, team.id, 'Let me in'), status).toBeNull()
      expect(names(await channelsOf(stranger)), status).toEqual([other.name])
      await prisma.membership.delete({ where: { id: membership.id } })
    }
    expect(await prisma.message.count({ where: { text: 'Let me in' } })).toBe(0)
  })

  it('shows a message with who wrote it and when, in the order written', async () => {
    await wrote(member, team.id, 'Second', 60)
    await wrote(lead, team.id, 'First', 120)
    expect(await sendMessage(member, team.id, 'Third\nwith a second line')).toBe('sent')
    const channel = (await getChannel(lead, team.id))!
    expect(channel).toMatchObject({
      id: team.id,
      name: 'Asheville',
      team: true,
      kind: 'local_group',
      slug: 'asheville',
      people: 4,
      ended: false,
      earlier: null,
    })
    expect(channel.messages.map(({ text, author }) => [author.name, text])).toEqual([
      ['Lead', 'First'],
      ['Member', 'Second'],
      ['Member', 'Third\nwith a second line'],
    ])
    expect(channel.messages[2].author).toEqual({ id: member.id, name: 'Member', inHub: true })
    expect(Date.now() - channel.messages[2].at.getTime()).toBeLessThan(5000)
    expect((await getChannel(member, project.id))?.team).toBe(false)
    // Nothing to send is not sent.
    expect(await sendMessage(member, team.id, '')).toBeNull()
  })

  it('makes a channel’s row with its first message, and one row of two first messages at once', async () => {
    expect(await prisma.conversation.count()).toBe(0)
    expect(await getChannel(member, team.id)).toMatchObject({ messages: [] })
    expect(await prisma.conversation.count()).toBe(0)
    const sent = await Promise.all(
      [lead, member, creator, manager].map((person) => sendMessage(person, team.id, person.name)),
    )
    expect(sent).toEqual(['sent', 'sent', 'sent', 'sent'])
    expect(await prisma.conversation.count()).toBe(1)
    expect(await texts(member, team.id)).toHaveLength(4)
  })

  it('stands in the list of its members and its lead, by name, and in no list of whoever only manages it', async () => {
    const none = { last: null, unread: 0 }
    expect(await listConversations(member)).toEqual({
      teams: [{ id: team.id, name: 'Asheville', kind: 'team', ...none }],
      projects: [
        { id: quest.id, name: 'Calls', kind: 'project', ...none },
        { id: project.id, name: 'Movie night', kind: 'project', ...none },
      ],
      dms: [],
    })
    // The team's lead, who manages its project without being in it; an admin, in nothing.
    expect(names(await channelsOf(lead))).toEqual(['Asheville'])
    expect(await channelsOf(admin)).toEqual([])
    expect(await channelsOf(stranger)).toEqual([])
    // A lead whose membership is gone leads it still, and has it.
    await prisma.membership.deleteMany({ where: { userId: lead.id } })
    expect(names(await channelsOf(lead))).toEqual(['Asheville'])
    expect(await sendMessage(lead, team.id, 'Still here')).toBe('sent')
    // A creator who left their project manages it still: it opens, and stands in no list.
    await prisma.membership.deleteMany({ where: { userId: creator.id, groupId: project.id } })
    expect(names(await channelsOf(creator))).toEqual(['Asheville'])
    expect(await sendMessage(creator, project.id, 'From outside')).toBe('sent')
  })

  it('leaves a hidden group’s channel to whoever manages it alone', async () => {
    await wrote(member, project.id, 'Before it was hidden')
    await updateSettings(admin, team.id, { hidden: true })
    // The team's: its lead and admins; its project's with it: its creator, its manager, the team's lead.
    expect(await texts(member, team.id)).toBeNull()
    expect(await sendMessage(member, team.id, 'Hidden from me')).toBeNull()
    expect(names(await channelsOf(member))).toEqual(['Calls'])
    expect(await listWatched(member, team.id)).toEqual([personTopic(member.id), quest.id])
    expect(await sendMessage(lead, team.id, 'For those who manage it')).toBe('sent')
    expect(names(await channelsOf(lead))).toEqual(['Asheville'])
    expect(await texts(admin, team.id)).toEqual(['For those who manage it'])
    for (const person of [creator, manager, lead, admin]) {
      expect(await texts(person, project.id), person.name).toEqual(['Before it was hidden'])
    }
    expect(names(await channelsOf(manager))).toEqual(['Movie night'])
    // Shown again, it is its members' again, with what was written meanwhile.
    await updateSettings(admin, team.id, { hidden: false })
    expect(await texts(member, team.id)).toEqual(['For those who manage it'])
  })

  it('puts whoever leaves or is removed out at once, and keeps what they wrote, under their name', async () => {
    await sendMessage(member, team.id, 'I was here')
    await sendMessage(manager, team.id, 'So was I')
    expect(await leave(member, team.slug, 'member')).not.toBeNull()
    expect(await removeMember(lead, team.id, manager.id)).toBe(true)
    for (const person of [member, manager]) {
      expect(await texts(person, team.id), person.name).toBeNull()
      expect(await sendMessage(person, team.id, 'Once more'), person.name).toBeNull()
      // With the team's membership went the project's (rule 38).
      expect(await texts(person, project.id), person.name).toBeNull()
    }
    expect(names(await channelsOf(member))).toEqual(['Calls'])
    expect((await getChannel(lead, team.id))?.messages).toMatchObject([
      { text: 'I was here', author: { name: 'Member', inHub: true } },
      { text: 'So was I', author: { name: 'Manager', inHub: true } },
    ])
    expect((await getChannel(lead, team.id))?.people).toBe(2)
  })

  it('keeps what somebody wrote who is taken out of the hub, who reads and writes no more', async () => {
    await sendMessage(member, team.id, 'I was here')
    expect(await takeOut(admin, member.id)).toBe(true)
    const out = await fresh(member)
    expect(await texts(out, team.id)).toBeNull()
    expect(await listConversations(out)).toBeNull()
    expect(await sendMessage(out, team.id, 'Once more')).toBeNull()
    expect((await getChannel(lead, team.id))?.messages).toMatchObject([
      { text: 'I was here', author: { id: member.id, name: 'Member', inHub: false } },
    ])
  })

  it('takes no message in a project that has ended, which leaves the lists and still opens', async () => {
    await sendMessage(member, project.id, 'While it ran')
    expect(await endProject(creator, project.slug, 'done')).not.toBeNull()
    for (const person of [member, creator, admin]) {
      expect(await sendMessage(person, project.id, 'After the end'), person.name).toBe('ended')
      expect(await getChannel(person, project.id), person.name).toMatchObject({
        ended: true,
        messages: [{ text: 'While it ran' }],
      })
    }
    expect(names(await channelsOf(member))).toEqual(['Asheville', 'Calls'])
    expect(await listWatched(member, null)).not.toContain(project.id)
    // Open on a page, it is watched still.
    expect(await listWatched(member, project.id)).toContain(project.id)
    expect(await prisma.message.count()).toBe(1)
    await reopenProject(creator, project.slug)
    expect(await sendMessage(member, project.id, 'It runs again')).toBe('sent')
    expect(names(await channelsOf(member))).toEqual(['Asheville', 'Calls', 'Movie night'])
  })

  it('goes with its group', async () => {
    await sendMessage(member, team.id, 'In the team')
    await sendMessage(member, project.id, 'In its project')
    await sendMessage(member, quest.id, 'In the quest')
    // A team takes its projects along (rule 11), and each its channel.
    expect(await removeGroup(admin, team.id)).toBe('local_group')
    expect(await prisma.conversation.count()).toBe(1)
    expect(await prisma.message.findMany({ select: { text: true } })).toEqual([
      { text: 'In the quest' },
    ])
    expect(await getChannel(admin, team.id)).toBeNull()
  })

  it('tells whoever has the channel in their list or open that something changed, and nobody else', async () => {
    expect(await listWatched(member, null)).toEqual(
      expect.arrayContaining([personTopic(member.id), team.id, project.id, quest.id]),
    )
    expect(await listWatched(member, null)).toHaveLength(4)
    // An admin has it in no list: open on their page, it is watched; one they may not open is not.
    expect(await listWatched(admin, null)).toEqual([personTopic(admin.id)])
    expect(await listWatched(admin, team.id)).toEqual([personTopic(admin.id), team.id])
    expect(await listWatched(stranger, team.id)).toEqual([personTopic(stranger.id)])
    const heard: string[] = []
    const ends = [
      listen(lead.id, (await listWatched(lead, null))!, () => heard.push('lead')),
      listen(admin.id, (await listWatched(admin, team.id))!, () => heard.push('admin')),
      listen(stranger.id, (await listWatched(stranger, team.id))!, () => heard.push('stranger')),
    ]
    const before = Date.now()
    expect(await sendMessage(member, team.id, 'Hello')).toBe('sent')
    expect(heard.sort()).toEqual(['admin', 'lead'])
    expect(changedSince([team.id], before)).toBe(true)
    expect(changedSince([project.id, quest.id], before)).toBe(false)
    // What is not sent changes nothing.
    await sendMessage(stranger, team.id, 'Let me in')
    await sendMessage(member, team.id, '')
    expect(heard).toHaveLength(2)
    for (const end of ends) end?.()
    await sendMessage(member, team.id, 'Nobody listens')
    expect(heard).toHaveLength(2)
  })
})

describe('rule 57: a DM is between two people, and theirs alone', () => {
  it('opens with anybody who has messaging, also before its first message, which begins it', async () => {
    const page = await getDm(member, stranger.id)
    expect(page).toEqual({
      other: { id: stranger.id, name: 'Stranger', town: null, inHub: true },
      writes: true,
      messages: [],
      earlier: null,
      readUpTo: null,
    })
    expect(await prisma.conversation.count()).toBe(0)
    expect(await sendDm(member, stranger.id, 'Hi, are you coming Thursday?')).toBe('sent')
    expect(await sendDm(stranger, member.id, 'Yes!')).toBe('sent')
    // One DM of the two, whoever began it.
    expect(await prisma.conversation.count({ where: { groupId: null } })).toBe(1)
    for (const [one, other] of [
      [member, stranger],
      [stranger, member],
    ]) {
      expect(await dmTexts(one, other)).toEqual(['Hi, are you coming Thursday?', 'Yes!'])
    }
    // Not with oneself, nor with nobody.
    expect(await getDm(member, member.id)).toBeNull()
    expect(await sendDm(member, member.id, 'Note to self')).toBeNull()
    expect(await getDm(member, 'no-such-person')).toBeNull()
    expect(await sendDm(member, 'no-such-person', 'Hello?')).toBeNull()
  })

  it('makes one DM of two first messages at one moment, from both sides', async () => {
    const sent = await Promise.all([
      sendDm(member, stranger.id, 'One'),
      sendDm(stranger, member.id, 'Two'),
      sendDm(member, stranger.id, 'Three'),
    ])
    expect(sent).toEqual(['sent', 'sent', 'sent'])
    expect(await prisma.conversation.count()).toBe(1)
    expect((await dmTexts(member, stranger))?.sort()).toEqual(['One', 'Three', 'Two'])
  })

  it('offers no DM with whoever has no messaging, and is read, not written, once one of the two has none', async () => {
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    // The stranger has no messaging: no DM is begun with them.
    expect(await getDm(member, stranger.id)).toBeNull()
    expect(await sendDm(member, stranger.id, 'Hello')).toBeNull()
    expect(await getDm(member, admin.id)).toMatchObject({ writes: true })
    expect(await sendDm(member, admin.id, 'Hello')).toBe('sent')
    // Taken out of the hub, the member reads nothing; the admin reads it, and writes no more.
    vi.stubEnv('MESSAGING', 'everyone')
    expect(await takeOut(admin, member.id)).toBe(true)
    const out = await fresh(member)
    expect(await getDm(out, admin.id)).toBeNull()
    expect(await sendDm(out, admin.id, 'Hello?')).toBeNull()
    expect(await getDm(admin, member.id)).toMatchObject({
      other: { name: 'Member', town: null, inHub: false },
      writes: false,
      messages: [{ text: 'Hello' }],
    })
    expect(await sendDm(admin, member.id, 'Are you there?')).toBeNull()
    expect(names(rowsOf(await listConversations(admin)))).toEqual(['Member'])
    // One that has no message opens with nobody outside the hub.
    expect(await getDm(admin, (await createPerson({ standing: 'applied' })).id)).toBeNull()
  })

  it('names the other person’s town as the hub shows it, of whoever is in it', async () => {
    await prisma.user.update({ where: { id: stranger.id }, data: { zip: '28801', state: 'NC' } })
    expect((await getDm(member, stranger.id))?.other.town).toBe('Asheville, NC')
  })

  it('gives a DM to nobody but its two people: no function of data/ does, to an admin, a lead or anybody else', async () => {
    await sendDm(member, stranger.id, 'Between the two of us')
    const [dm] = await prisma.conversation.findMany({ where: { groupId: null } })
    const [said] = await prisma.message.findMany({ where: { conversationId: dm.id } })
    // Every id of it that a page or a form could name, and its people's.
    const ids = [dm.id, said.id, member.id, stranger.id, team.id]
    const calls: Record<string, (person: Person, id: string) => Promise<unknown>> = {
      listConversations: (person) => listConversations(person),
      getChannel: (person, id) => getChannel(person, id),
      getDm: (person, id) => getDm(person, id),
      sendMessage: (person, id) => sendMessage(person, id, 'Mine'),
      sendDm: (person, id) => sendDm(person, id, 'Mine'),
      markRead: (person, id) => markRead(person, id),
      listWatched: (person, id) => listWatched(person, id),
      noteSwitch: () => noteSwitch(),
    }
    // The test knows every function of data/messages.ts.
    const exported = Object.entries(messaging)
      .filter(([, value]) => typeof value === 'function')
      .map(([name]) => name)
    expect(exported.sort()).toEqual(Object.keys(calls).sort())
    for (const person of [admin, lead, manager, creator]) {
      for (const id of ids) {
        for (const [name, call] of Object.entries(calls)) {
          const answer = JSON.stringify((await call(person, id)) ?? null)
          expect(answer, `${name}(${person.name}, ${id})`).not.toContain('Between the two of us')
        }
      }
    }
    // What they sent went nowhere near it.
    expect(await dmTexts(member, stranger)).toEqual(['Between the two of us'])
    expect(await prisma.readMark.count({ where: { conversationId: dm.id } })).toBe(1)
    // No other module of data/ reads a table of messaging: deletion counts a person's own rows.
    const reading = readdirSync('data')
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .filter((file) =>
        /prisma\.(message|conversation|readMark)\b|FROM (messages|conversations|read_marks)\b/.test(
          readFileSync(`data/${file}`, 'utf8'),
        ),
      )
    expect(reading).toEqual(['messages.ts'])
  })

  it('stands in the list of its two people once it has a message, the newest first', async () => {
    expect((await listConversations(member))?.dms).toEqual([])
    await wroteTo(stranger, member, 'Older', 120)
    await wroteTo(member, admin, 'Newer', 60)
    expect((await listConversations(member))?.dms).toMatchObject([
      {
        id: admin.id,
        kind: 'dm',
        name: 'Admin',
        last: { author: 'Member', mine: true, text: 'Newer' },
        unread: 0,
      },
      {
        id: stranger.id,
        kind: 'dm',
        name: 'Stranger',
        last: { author: 'Stranger', mine: false, text: 'Older' },
        unread: 1,
      },
    ])
    expect(names((await listConversations(lead))?.dms ?? null)).toEqual([])
    // A DM whose messages are all gone stands in no list.
    await prisma.message.deleteMany({ where: { text: 'Newer' } })
    expect(names((await listConversations(member))?.dms ?? null)).toEqual(['Stranger'])
  })

  it('tells both of its people, on every page of theirs, and nobody else', async () => {
    const heard: string[] = []
    for (const person of [member, stranger, admin]) {
      listen(person.id, (await listWatched(person, null))!, () => heard.push(person.name))
    }
    expect(await sendDm(member, stranger.id, 'Hello')).toBe('sent')
    expect(heard.sort()).toEqual(['Member', 'Stranger'])
  })

  it('goes whole with either of its two people, the other one’s half too, also from history', async () => {
    await sendDm(member, stranger.id, 'Mine to you')
    await sendDm(stranger, member.id, 'Yours to me')
    await sendDm(stranger, lead.id, 'To somebody else')
    await createMembership(stranger.id, quest.id, 'member')
    await sendMessage(stranger, quest.id, 'In a channel')
    expect((await ownAccount(member))?.rows).toMatchObject({
      messages: 1,
      directMessages: 1,
      readMarks: 1,
    })
    const kept = async () =>
      (
        await prisma.$queryRaw<{ text: string }[]>`
          SELECT DISTINCT coalesce(after, before)->>'text' AS text FROM history
          WHERE table_name = 'messages' ORDER BY 1`
      ).map(({ text }) => text)
    expect(await kept()).toEqual(['In a channel', 'Mine to you', 'To somebody else', 'Yours to me'])
    expect(await deleteOwnAccount(member)).toBe(true)
    // The stranger's half went with it, here and in history; their other DM and channel stay.
    expect(
      await prisma.message.findMany({ select: { text: true }, orderBy: { text: 'asc' } }),
    ).toEqual([{ text: 'In a channel' }, { text: 'To somebody else' }])
    expect(await kept()).toEqual(['In a channel', 'To somebody else'])
    expect(await historyNaming(member.id)).toBe(0)
    expect(await dmTexts(stranger, lead)).toEqual(['To somebody else'])
    expect((await listConversations(stranger))?.dms.map(({ name }) => name)).toEqual(['Lead'])
  })
})

describe('what is unread (Spec 7 and 12)', () => {
  it('counts what others wrote after the reader’s mark, never their own, and moves the mark forward alone', async () => {
    await wrote(lead, team.id, 'One', 50)
    await wrote(manager, team.id, 'Two', 40)
    const three = await wrote(lead, team.id, 'Three', 30)
    expect((await unread(member)).Asheville).toBe(3)
    expect((await unread(lead)).Asheville).toBe(1)
    // Read up to the second: the third is unread.
    const two = await prisma.message.findFirstOrThrow({ where: { text: 'Two' } })
    expect(await markRead(member, two.id)).toBe(true)
    expect((await unread(member)).Asheville).toBe(1)
    expect((await getChannel(member, team.id))?.readUpTo).toEqual(two.createdAt)
    // Never back.
    const one = await prisma.message.findFirstOrThrow({ where: { text: 'One' } })
    expect(await markRead(member, one.id)).toBe(true)
    expect((await unread(member)).Asheville).toBe(1)
    expect(await markRead(member, three.id)).toBe(true)
    expect((await unread(member)).Asheville).toBe(0)
    // On every device: the mark is the person's.
    expect(await prisma.readMark.count()).toBe(1)
  })

  it('reads a conversation up to one’s own message', async () => {
    await wrote(lead, team.id, 'Are you coming?', 30)
    expect((await unread(member)).Asheville).toBe(1)
    expect(await sendMessage(member, team.id, 'Yes')).toBe('sent')
    expect((await unread(member)).Asheville).toBe(0)
    expect((await unread(lead)).Asheville).toBe(1)
    expect(await sendDm(lead, member.id, 'Great')).toBe('sent')
    expect(await unread(member)).toMatchObject({ Lead: 1 })
    expect(await unread(lead)).toMatchObject({ Member: 0 })
  })

  it('marks only a conversation in the reader’s list: not one they only manage, nor of a project that has ended, nor somebody else’s', async () => {
    const message = await wrote(member, project.id, 'For the project', 30)
    // The team's lead manages its project without being in it: nothing counts for them.
    expect(await markRead(lead, message.id)).toBe(false)
    expect((await getChannel(lead, project.id))?.readUpTo).toBeNull()
    expect(await markRead(stranger, message.id)).toBe(false)
    expect(await markRead(admin, message.id)).toBe(false)
    expect(await markRead(manager, message.id)).toBe(true)
    await endProject(creator, project.slug, 'done')
    expect(await markRead(creator, message.id)).toBe(false)
    expect((await getChannel(creator, project.id))?.readUpTo).toBeNull()
    expect(await markRead(member, 'no-such-message')).toBe(false)
    const dm = await wroteTo(member, stranger, 'Private', 10)
    expect(await markRead(admin, dm.id)).toBe(false)
    expect(await markRead(stranger, dm.id)).toBe(true)
    expect(await prisma.readMark.count()).toBe(2)
  })

  it('counts from when somebody became a member: what was written before counts as read, also anew when they come back', async () => {
    await wrote(lead, team.id, 'Before the stranger came', 60)
    const membership = await createMembership(stranger.id, team.id, 'member', null, secondsAgo(30))
    expect(membership.memberSince).toEqual(membership.createdAt)
    await wrote(lead, team.id, 'After', 10)
    expect((await unread(stranger)).Asheville).toBe(1)
    const page = (await getChannel(stranger, team.id))!
    expect(page.readUpTo).toEqual(membership.memberSince)
    // Leaving and joining again counts from then: what was written while they were gone too.
    expect(await leave(stranger, team.slug, 'member')).not.toBeNull()
    await wrote(lead, team.id, 'While they were gone', 5)
    expect(await joinOpen(stranger, team.slug)).not.toBeNull()
    expect((await unread(stranger)).Asheville).toBe(0)
  })

  it('notes since when a member is one, whatever makes them one, and of nobody else', async () => {
    const applied = await createMembership(
      stranger.id,
      team.id,
      'pending',
      'Let me in',
      secondsAgo(600),
    )
    expect(applied.memberSince).toBeNull()
    const accepted = await prisma.membership.update({
      where: { id: applied.id },
      data: { status: 'member' },
    })
    expect(Date.now() - accepted.memberSince!.getTime()).toBeLessThan(5000)
    // Changing what else a membership has changes nothing of it.
    const trial = await prisma.membership.update({
      where: { id: applied.id },
      data: { trial: true },
    })
    expect(trial.memberSince).toEqual(accepted.memberSince)
    const undone = await prisma.membership.update({
      where: { id: applied.id },
      data: { status: 'pending' },
    })
    expect(undone.memberSince).toBeNull()
  })

  it('counts from when the reader got into the hub, and from when the switch gave them messaging', async () => {
    await wrote(lead, team.id, 'Long ago', 120)
    await wrote(lead, team.id, 'Lately', 30)
    await prisma.user.update({ where: { id: member.id }, data: { acceptedAt: secondsAgo(60) } })
    expect((await unread(await fresh(member))).Asheville).toBe(1)
    await prisma.user.update({ where: { id: member.id }, data: { messagingFrom: secondsAgo(10) } })
    expect((await unread(await fresh(member))).Asheville).toBe(0)
    expect((await getChannel(await fresh(member), team.id))?.readUpTo).toEqual(
      (await fresh(member)).messagingFrom,
    )
    // A DM too.
    await wroteTo(stranger, member, 'Before', 20)
    await wroteTo(stranger, member, 'After', 0)
    expect((await unread(await fresh(member))).Stranger).toBe(1)
  })

  it('counts what was written while a group was hidden as read for its members, once it is shown again', async () => {
    await wrote(member, team.id, 'Unread before', 120)
    await updateSettings(admin, team.id, { hidden: true })
    await wrote(lead, team.id, 'While hidden', 60)
    await wrote(lead, project.id, 'While its team was hidden', 60)
    await updateSettings(admin, team.id, { hidden: false })
    const { shownAt } = await prisma.group.findUniqueOrThrow({ where: { id: team.id } })
    expect(Date.now() - shownAt!.getTime()).toBeLessThan(5000)
    // A moment that the test's clock and the database's do not share.
    await prisma.group.update({ where: { id: team.id }, data: { shownAt: secondsAgo(30) } })
    await wrote(lead, team.id, 'Shown again', 10)
    expect(await unread(member)).toMatchObject({ Asheville: 1, 'Movie night': 0 })
    expect(await unread(manager)).toMatchObject({ Asheville: 1, 'Movie night': 0 })
  })

  it('gives every page of a conversation up to when it counts as read, as it renders: the New line’s place', async () => {
    const one = await wrote(lead, team.id, 'One', 30)
    await wrote(lead, team.id, 'Two', 20)
    await markRead(member, one.id)
    expect((await getChannel(member, team.id))?.readUpTo).toEqual(one.createdAt)
    // Without a mark, from when they became a member; nothing for whoever is in no list of it.
    expect((await getChannel(manager, team.id))?.readUpTo).toEqual(
      (
        await prisma.membership.findFirstOrThrow({
          where: { userId: manager.id, groupId: team.id },
        })
      ).memberSince,
    )
    expect((await getChannel(admin, team.id))?.readUpTo).toBeNull()
  })

  it('counts nothing of a channel that somebody only manages, or of a project that has ended', async () => {
    await wrote(member, project.id, 'For the project', 30)
    expect(await unread(lead)).toEqual({ Asheville: 0 })
    expect((await unread(manager))['Movie night']).toBe(1)
    await endProject(creator, project.slug, 'done')
    expect(await unread(manager)).toEqual({ Asheville: 0 })
  })
})

describe('how a conversation opens (Spec 13)', () => {
  it('opens with its newest messages, and shows earlier ones from where "Show earlier messages" leads', async () => {
    const conversation = await prisma.conversation.create({ data: { groupId: team.id } })
    await prisma.message.createMany({
      data: Array.from({ length: NEWEST * 2 + 10 }, (_, index) => ({
        conversationId: conversation.id,
        authorId: lead.id,
        text: `Message ${index}`,
        createdAt: secondsAgo(1000 - index),
      })),
    })
    const newest = (await getChannel(member, team.id))!
    expect(newest.messages).toHaveLength(NEWEST)
    expect(newest.messages[0].text).toBe(`Message ${NEWEST + 10}`)
    expect(newest.messages.at(-1)?.text).toBe(`Message ${NEWEST * 2 + 9}`)
    // "Show earlier messages" leads to where the next hundred begin, and then on to the first.
    const earlier = (await getChannel(member, team.id, newest.earlier))!
    expect(earlier.messages).toHaveLength(NEWEST * 2)
    expect(earlier.messages[0].text).toBe('Message 10')
    const first = (await getChannel(member, team.id, earlier.earlier))!
    expect(first.messages).toHaveLength(NEWEST * 2 + 10)
    expect(first.earlier).toBeNull()
    // An address of another conversation's message, or of none, opens with the newest.
    const elsewhere = await wrote(member, project.id, 'Elsewhere')
    expect((await getChannel(member, team.id, elsewhere.id))?.messages).toHaveLength(NEWEST)
    expect((await getChannel(member, team.id, 'no-such-message'))?.messages).toHaveLength(NEWEST)
  })
})

describe('what one person sends (Spec 14)', () => {
  it('stores a message that arrives twice once, and nobody’s under somebody else’s id', async () => {
    const key = crypto.randomUUID()
    const twice = await Promise.all([
      sendMessage(member, team.id, 'Once', key),
      sendMessage(member, team.id, 'Once', key),
    ])
    expect(twice).toEqual(['sent', 'sent'])
    expect(await sendMessage(member, team.id, 'Once', key)).toBe('sent')
    expect(await texts(member, team.id)).toEqual(['Once'])
    expect(await sendMessage(lead, team.id, 'Mine', key)).toBeNull()
    expect(await sendDm(stranger, member.id, 'Mine', key)).toBeNull()
    expect(await prisma.message.count()).toBe(1)
  })

  it('refuses a message too many in a minute, and a DM too many begun in a day', async () => {
    const conversation = await prisma.conversation.create({ data: { groupId: team.id } })
    await prisma.message.createMany({
      data: Array.from({ length: LIMITS.perMinute }, (_, index) => ({
        conversationId: conversation.id,
        authorId: member.id,
        text: `Fast ${index}`,
        createdAt: secondsAgo(50),
      })),
    })
    expect(await sendMessage(member, team.id, 'One more')).toBe('minute')
    expect(await sendDm(member, stranger.id, 'One more')).toBe('minute')
    expect(await sendMessage(lead, team.id, 'Somebody else')).toBe('sent')
    await prisma.message.updateMany({ data: { createdAt: secondsAgo(61) } })
    expect(await sendMessage(member, team.id, 'One more')).toBe('sent')
    // DMs: those the person began in the last day, not those somebody began with them.
    const people = await Promise.all(
      Array.from({ length: LIMITS.dmsPerDay }, () => createPerson({ name: 'Somebody' })),
    )
    for (const other of people) {
      const [firstId, secondId] = [member.id, other.id].sort()
      await prisma.conversation.create({
        data: {
          firstId,
          secondId,
          messages: { create: { authorId: member.id, text: 'Hi', createdAt: secondsAgo(120) } },
        },
      })
    }
    await wroteTo(stranger, lead, 'Begun by somebody else')
    expect(await sendDm(member, lead.id, 'Hello')).toBe('day')
    expect(await sendDm(member, people[0].id, 'Hello again')).toBe('sent')
    expect(await sendDm(lead, member.id, 'Hello')).toBe('sent')
    expect(await sendDm(member, lead.id, 'Hello back')).toBe('sent')
    await prisma.conversation.updateMany({ data: { createdAt: secondsAgo(86_401) } })
    expect(await sendDm(member, admin.id, 'Hello')).toBe('sent')
  })
})

describe('the switch’s moments (Spec 7 and 34)', () => {
  it('notes where the switch stands, and whom a change gave messaging since when', async () => {
    vi.stubEnv('MESSAGING', 'some')
    vi.stubEnv('MESSAGING_FOR', member.email)
    // The first start that notes it has nothing to compare with.
    await noteSwitch(secondsAgo(100))
    expect(await prisma.messagingSwitch.findUnique({ where: { id: 1 } })).toMatchObject({
      position: 'some',
      named: [member.email],
    })
    expect(await prisma.user.count({ where: { messagingFrom: { not: null } } })).toBe(0)
    // To everyone: whoever had none so far counts from then, the admins and the member not.
    vi.stubEnv('MESSAGING', 'everyone')
    const then = secondsAgo(50)
    await noteSwitch(then)
    const outside = await createPerson({ standing: 'signed_up' })
    expect(
      (await prisma.user.findMany({ where: { messagingFrom: then }, select: { name: true } }))
        .map(({ name }) => name)
        .sort(),
    ).toEqual(['Creator', 'Lead', 'Manager', 'Stranger'])
    expect((await fresh(outside)).messagingFrom).toBeNull()
    // A start that finds it where it stood changes nothing.
    await noteSwitch(secondsAgo(10))
    expect(await prisma.user.count({ where: { messagingFrom: then } })).toBe(4)
    // Off and on again: from then.
    vi.stubEnv('MESSAGING', 'off')
    await noteSwitch(secondsAgo(5))
    vi.stubEnv('MESSAGING', 'everyone')
    const again = secondsAgo(1)
    await noteSwitch(again)
    expect(await prisma.user.count({ where: { messagingFrom: again } })).toBe(6)
  })
})

describe('what deleting an account takes of messaging, and what history keeps (Spec 6, 27)', () => {
  it('counts what the person wrote among what goes, and deletes it with them, from history too', async () => {
    await sendMessage(member, team.id, 'Mine, one')
    await sendMessage(member, project.id, 'Mine, two')
    await sendMessage(lead, team.id, 'The lead’s')
    expect((await ownAccount(member))?.rows).toMatchObject({ messages: 2, readMarks: 2 })
    // History has each message whole (the migration `history`): what it said stays there.
    const kept = async () =>
      (
        await prisma.$queryRaw<{ text: string }[]>`
          SELECT after->>'text' AS text FROM history
          WHERE table_name = 'messages' AND op = 'INSERT' ORDER BY id`
      ).map(({ text }) => text)
    expect(await kept()).toEqual(['Mine, one', 'Mine, two', 'The lead’s'])
    expect(await deleteOwnAccount(member)).toBe(true)
    expect(await texts(lead, team.id)).toEqual(['The lead’s'])
    expect(await prisma.message.count()).toBe(1)
    expect(await historyNaming(member.id)).toBe(0)
    expect(await kept()).toEqual(['The lead’s'])
    // The channels stay, with what the others wrote; their read marks went with them.
    expect(await prisma.conversation.count()).toBe(2)
    expect(await prisma.readMark.count()).toBe(1)
  })

  it('keeps in history what a message said when its row is removed, until its author is deleted', async () => {
    const message = await wrote(manager, team.id, 'Said, then taken back')
    await prisma.message.delete({ where: { id: message.id } })
    expect(await texts(lead, team.id)).toEqual([])
    const removed = await prisma.$queryRaw<{ text: string }[]>`
      SELECT before->>'text' AS text FROM history WHERE table_name = 'messages' AND op = 'DELETE'`
    expect(removed).toEqual([{ text: 'Said, then taken back' }])
    expect(await deletePersonRow(manager.id)).toBe(true)
    expect(await prisma.history.count({ where: { table: 'messages' } })).toBe(0)
  })

  it('keeps no read mark in history, and where the switch stood as every table', async () => {
    await sendMessage(member, team.id, 'Read')
    await noteSwitch()
    expect(await prisma.history.count({ where: { table: 'read_marks' } })).toBe(0)
    expect(await prisma.history.count({ where: { table: 'messaging_switch' } })).toBe(1)
  })
})
