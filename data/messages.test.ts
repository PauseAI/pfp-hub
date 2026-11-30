import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGroup, createMembership, createPerson, secondsAgo } from '@/test/factories'
import { historyNaming } from '@/test/history'
import { changedSince, listen, resetLive } from '@/lib/live'
import { deleteOwnAccount, deletePersonRow, ownAccount } from './deletion'
import { takeOut } from './hub'
import { removeGroup, updateSettings } from './manage'
import { leave, removeMember } from './memberships'
import { getChannel, listChannels, listWatched, NEWEST, sendMessage } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { endProject, reopenProject } from './projects'
import { hasMessaging } from './rules'

// One test per rule of messaging (data/rules.ts, 55 and 56; the vault's project ",implement
// messaging in the hub", Spec 3, 4 and 34, with what Spec 6 and 27 ask of its tables), on a
// small world: a local group with its lead and a member; a project of that group, which its
// creator and a manager manage; a quest that anybody joins; an admin, who is in none of them;
// and a stranger, who is in the hub and in nothing.

let admin: Person, lead: Person, member: Person, creator: Person, manager: Person, stranger: Person
let team: { id: string; slug: string }, project: { id: string; slug: string }
let quest: { id: string; slug: string }

const fresh = (person: Person) => prisma.user.findUniqueOrThrow({ where: { id: person.id } })
const names = (channels: { name: string }[]) => channels.map(({ name }) => name)
const texts = async (person: Person, id: string) =>
  (await getChannel(person, id))?.messages.map(({ text }) => text) ?? null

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
  for (const person of [lead, member, creator, manager]) {
    await createMembership(person.id, team.id, 'member')
  }
  for (const person of [member, creator, manager]) {
    await createMembership(person.id, project.id, 'member')
  }
  await prisma.manager.create({ data: { userId: manager.id, groupId: project.id } })
  await createMembership(member.id, quest.id, 'member')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('rule 55: messaging is for whoever is in the hub and has it by its switch', () => {
  /** What messaging gives a member of the team's channel, in which the lead wrote. */
  async function has(person: Person) {
    const [channels, channel, watched] = await Promise.all([
      listChannels(person),
      getChannel(person, team.id),
      listWatched(person, team.id),
    ])
    const sent = await sendMessage(person, team.id, 'Mine')
    await prisma.message.deleteMany({ where: { text: 'Mine' } })
    const all = channels.length > 0 && channel !== null && watched !== null && sent === 'sent'
    const none = channels.length === 0 && channel === null && watched === null && sent === null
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
    expect(names(await listChannels(member))).toEqual(['Asheville', 'Calls', 'Movie night'])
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
      expect(names(await listChannels(stranger)), status).toEqual([other.name])
      await prisma.membership.delete({ where: { id: membership.id } })
    }
    expect(await prisma.message.count({ where: { text: 'Let me in' } })).toBe(0)
  })

  it('shows a message with who wrote it and when, in the order written, the newest of them', async () => {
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
    // More than a page shows: its newest.
    const conversation = await prisma.conversation.findUniqueOrThrow({
      where: { groupId: team.id },
    })
    await prisma.message.createMany({
      data: Array.from({ length: NEWEST }, (_, index) => ({
        conversationId: conversation.id,
        authorId: lead.id,
        text: `Older ${index}`,
        createdAt: secondsAgo(1000 + index),
      })),
    })
    const shown = (await texts(lead, team.id))!
    expect(shown).toHaveLength(NEWEST)
    expect(shown.slice(-3)).toEqual(['First', 'Second', 'Third\nwith a second line'])
    expect(shown[0]).toBe(`Older ${NEWEST - 4}`)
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
    expect(await listChannels(member)).toEqual([
      { id: team.id, name: 'Asheville', team: true },
      { id: quest.id, name: 'Calls', team: false },
      { id: project.id, name: 'Movie night', team: false },
    ])
    // The team's lead, who manages its project without being in it; an admin, in nothing.
    expect(names(await listChannels(lead))).toEqual(['Asheville'])
    expect(await listChannels(admin)).toEqual([])
    expect(await listChannels(stranger)).toEqual([])
    // A lead whose membership is gone leads it still, and has it.
    await prisma.membership.deleteMany({ where: { userId: lead.id } })
    expect(names(await listChannels(lead))).toEqual(['Asheville'])
    expect(await sendMessage(lead, team.id, 'Still here')).toBe('sent')
    // A creator who left their project manages it still: it opens, and stands in no list.
    await prisma.membership.deleteMany({ where: { userId: creator.id, groupId: project.id } })
    expect(names(await listChannels(creator))).toEqual(['Asheville'])
    expect(await sendMessage(creator, project.id, 'From outside')).toBe('sent')
  })

  it('leaves a hidden group’s channel to whoever manages it alone', async () => {
    await wrote(member, project.id, 'Before it was hidden')
    await updateSettings(admin, team.id, { hidden: true })
    // The team's: its lead and admins; its project's with it: its creator, its manager, the team's lead.
    expect(await texts(member, team.id)).toBeNull()
    expect(await sendMessage(member, team.id, 'Hidden from me')).toBeNull()
    expect(names(await listChannels(member))).toEqual(['Calls'])
    expect(await listWatched(member, team.id)).toEqual([quest.id])
    expect(await sendMessage(lead, team.id, 'For those who manage it')).toBe('sent')
    expect(names(await listChannels(lead))).toEqual(['Asheville'])
    expect(await texts(admin, team.id)).toEqual(['For those who manage it'])
    for (const person of [creator, manager, lead, admin]) {
      expect(await texts(person, project.id), person.name).toEqual(['Before it was hidden'])
    }
    expect(names(await listChannels(manager))).toEqual(['Movie night'])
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
    expect(names(await listChannels(member))).toEqual(['Calls'])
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
    expect(await listChannels(out)).toEqual([])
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
    expect(names(await listChannels(member))).toEqual(['Asheville', 'Calls'])
    expect(await listWatched(member, null)).not.toContain(project.id)
    // Open on a page, it is watched still.
    expect(await listWatched(member, project.id)).toContain(project.id)
    expect(await prisma.message.count()).toBe(1)
    await reopenProject(creator, project.slug)
    expect(await sendMessage(member, project.id, 'It runs again')).toBe('sent')
    expect(names(await listChannels(member))).toEqual(['Asheville', 'Calls', 'Movie night'])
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
      expect.arrayContaining([team.id, project.id, quest.id]),
    )
    expect(await listWatched(member, null)).toHaveLength(3)
    // An admin has it in no list: open on their page, it is watched; one they may not open is not.
    expect(await listWatched(admin, null)).toEqual([])
    expect(await listWatched(admin, team.id)).toEqual([team.id])
    expect(await listWatched(stranger, team.id)).toEqual([])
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

describe('what deleting an account takes of messaging, and what history keeps (Spec 6, 27)', () => {
  it('counts what the person wrote among what goes, and deletes it with them, from history too', async () => {
    await sendMessage(member, team.id, 'Mine, one')
    await sendMessage(member, project.id, 'Mine, two')
    await sendMessage(lead, team.id, 'The lead’s')
    expect((await ownAccount(member))?.rows).toMatchObject({ messages: 2 })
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
    // The channels stay, with what the others wrote.
    expect(await prisma.conversation.count()).toBe(2)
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
})
