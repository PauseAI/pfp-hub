import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { takeOut } from '@/data/hub'
import { updateSettings } from '@/data/manage'
import { applyTo, decide, joinOpen, leave } from '@/data/memberships'
import { prisma } from '@/data/prisma'
import { decideGroupRequest } from '@/data/requests'
import { createCommunity, requestLocalGroup } from '@/data/teams'
import { createGroup, createMembership, createPerson } from '@/test/factories'
import {
  channelIdOf,
  channelNameOf,
  connectDiscord,
  ensureGroupDiscord,
  setDiscordFetch,
  syncEverything,
  syncGroupLogged,
  syncRoles,
  tieChannel,
  tieTypedChannel,
} from './discord'

// Discord stands in as a small fake: a server with roles, channels and members, answering the
// calls lib/discord.ts makes. Each test sees what the bot did to it.

const GUILD = '900000000000000001'
const BOT = '900000000000000002'
const OTHER_ROLE = '900000000000000003'
const USER = '800000000000000001'
const LOCAL = '600000000000000011'
const PROJECTS = '600000000000000012'

type Channel = {
  id: string
  guild_id: string
  name: string
  type: number
  last_message_id: string | null
  overwrites: Record<string, unknown>
  parent_id?: string
}
let roles: Set<string>
let channels: Map<string, Channel>
/** The categories Discord refuses the bot a channel in: ones it does not see. */
let closed: Set<string>
let members: Map<string, string[]>
let calls: string[]
let next: number

function fakeDiscord(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input))
  const method = init?.method ?? 'GET'
  const path = url.pathname.replace('/api/v10', '')
  calls.push(`${method} ${path}`)
  const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) : null
  const json = (data: unknown, status = 200) => Promise.resolve(Response.json(data, { status }))
  const empty = (status = 204) => Promise.resolve(new Response(null, { status }))
  const id = () => String(700000000000000000n + BigInt(next++))
  let m: RegExpExecArray | null

  if (path === '/oauth2/token') return json({ access_token: 'person-token' })
  if (path === '/users/@me') {
    const auth = new Headers(init?.headers).get('authorization')
    return json(auth === 'Bearer person-token' ? { id: USER, username: 'jo_d' } : { id: BOT })
  }
  if (path === `/guilds/${GUILD}/roles` && method === 'POST') {
    const role = id()
    roles.add(role)
    return json({ id: role })
  }
  if ((m = /^\/guilds\/\d+\/roles\/(\d+)$/.exec(path)) && method === 'DELETE') {
    roles.delete(m[1])
    return empty()
  }
  if (path === `/guilds/${GUILD}/channels` && method === 'GET') return json([...channels.values()])
  if (path === `/guilds/${GUILD}/channels` && method === 'POST') {
    if (body.parent_id) {
      if (closed.has(body.parent_id)) return json({ message: 'Missing Access' }, 403)
      const inside = [...channels.values()].filter((one) => one.parent_id === body.parent_id)
      // A category holds 50 channels.
      if (inside.length >= 50) return json({ message: 'Invalid Form Body' }, 400)
    }
    const overwrites = Object.fromEntries(
      (body.permission_overwrites ?? []).map(({ id, ...overwrite }: { id: string }) => [
        id,
        overwrite,
      ]),
    )
    const channel = {
      id: id(),
      guild_id: GUILD,
      name: body.name,
      type: body.type,
      last_message_id: null,
      overwrites,
      ...(body.parent_id ? { parent_id: body.parent_id } : {}),
    }
    channels.set(channel.id, channel)
    return json(channel)
  }
  if ((m = /^\/channels\/(\d+)$/.exec(path))) {
    const channel = channels.get(m[1])
    if (!channel) return json({ message: 'Unknown Channel' }, 404)
    if (method === 'DELETE') {
      channels.delete(m[1])
      return json(channel)
    }
    return json(channel)
  }
  if ((m = /^\/channels\/(\d+)\/permissions\/(\d+)$/.exec(path))) {
    channels.get(m[1])!.overwrites[m[2]] = body
    return empty()
  }
  if ((m = /^\/guilds\/\d+\/members\/(\d+)$/.exec(path))) {
    if (method === 'PUT') {
      if (members.has(m[1])) return empty(204)
      members.set(m[1], body.roles)
      return json({}, 201)
    }
    const has = members.get(m[1])
    return has ? json({ roles: has }) : json({ message: 'Unknown Member' }, 404)
  }
  if ((m = /^\/guilds\/\d+\/members\/(\d+)\/roles\/(\d+)$/.exec(path))) {
    const has = members.get(m[1])!
    members.set(m[1], method === 'PUT' ? [...has, m[2]] : has.filter((r) => r !== m![2]))
    return empty()
  }
  throw new Error(`The fake has no ${method} ${path}`)
}

beforeEach(() => {
  process.env.DISCORD_CLIENT_ID = 'client'
  process.env.DISCORD_CLIENT_SECRET = 'secret'
  process.env.DISCORD_BOT_TOKEN = 'bot'
  process.env.DISCORD_GUILD_ID = GUILD
  roles = new Set([OTHER_ROLE])
  channels = new Map()
  closed = new Set()
  members = new Map()
  calls = []
  next = 1
  setDiscordFetch(fakeDiscord as typeof fetch)
})

afterEach(() => {
  for (const name of ['CLIENT_ID', 'CLIENT_SECRET', 'BOT_TOKEN', 'GUILD_ID']) {
    delete process.env[`DISCORD_${name}`]
  }
  setDiscordFetch(undefined)
})

const groupRow = (id: string) => prisma.group.findUniqueOrThrow({ where: { id } })

describe('a group’s role and channel', () => {
  it('are made for a stream: a role, and a channel named like its page that only the role sees', async () => {
    const group = await createGroup({ name: 'Town halls', slug: 'town-halls' })

    expect(await ensureGroupDiscord(group.id)).toBe(true)

    const { discordRoleId, discordChannelId } = await groupRow(group.id)
    expect(roles.has(discordRoleId!)).toBe(true)
    const channel = channels.get(discordChannelId!)!
    expect(channel.name).toBe('town-halls')
    expect(channel.overwrites).toEqual({
      [GUILD]: { type: 0, allow: '0', deny: '1024' },
      [discordRoleId!]: { type: 0, allow: '1024', deny: '0' },
      [BOT]: { type: 1, allow: String(1024 + 16), deny: '0' },
    })
  })

  const category = (id: string, name: string): Channel => ({
    id,
    guild_id: GUILD,
    name,
    type: 4,
    last_message_id: null,
    overwrites: {},
  })
  const channelOf = async (group: { id: string }) =>
    channels.get((await groupRow(group.id)).discordChannelId!)!

  it('are made in the category “Projects”, found by its name: a national team’s and a project’s', async () => {
    channels.set(LOCAL, category(LOCAL, 'Local communities'))
    // As an admin typed it: capitals aside.
    channels.set(PROJECTS, category(PROJECTS, 'PROJECTS'))
    const placed = [{ kind: 'national_team' }, { kind: 'quest' }, { kind: 'collab' }] as const

    for (const sort of placed) {
      const group = await createGroup(sort)
      await ensureGroupDiscord(group.id)

      const channel = await channelOf(group)
      expect(channel.parent_id).toBe(PROJECTS)
      // Private there too, by its own overwrites: the category has none.
      const { discordRoleId } = await groupRow(group.id)
      expect(Object.keys(channel.overwrites).sort()).toEqual([GUILD, BOT, discordRoleId].sort())
    }
  })

  it('are made outside every category where the server has none of that name, where it is full, and where Discord refuses the bot', async () => {
    channels.set(LOCAL, category(LOCAL, 'Local communities'))
    const team = await createGroup({ kind: 'national_team' })
    await ensureGroupDiscord(team.id)
    expect((await channelOf(team)).parent_id).toBeUndefined()

    channels.set(PROJECTS, category(PROJECTS, 'Projects'))
    for (let n = 0; n < 50; n++) {
      const id = String(600000000000000100n + BigInt(n))
      channels.set(id, { ...category(id, `project-${n}`), type: 0, parent_id: PROJECTS })
    }
    const project = await createGroup({ kind: 'collab' })
    await ensureGroupDiscord(project.id)
    expect((await channelOf(project)).parent_id).toBeUndefined()

    for (let n = 0; n < 50; n++) channels.delete(String(600000000000000100n + BigInt(n)))
    closed.add(PROJECTS)
    const group = await createGroup({ kind: 'national_team' })
    await ensureGroupDiscord(group.id)
    const channel = await channelOf(group)
    expect(channel.parent_id).toBeUndefined()
    expect(channel.overwrites[GUILD]).toEqual({ type: 0, allow: '0', deny: '1024' })
  })

  it('are made once: a second run changes nothing', async () => {
    const group = await createGroup({ kind: 'national_team' })
    await ensureGroupDiscord(group.id)
    calls = []

    await ensureGroupDiscord(group.id)

    expect(calls.filter((call) => !call.startsWith('GET'))).toEqual([])
  })

  it('are made once by runs that start at the same moment: Add, and a Save right after it', async () => {
    const group = await createGroup()

    await Promise.all([1, 2, 3].map(() => ensureGroupDiscord(group.id)))

    expect([...roles]).toEqual([OTHER_ROLE, (await groupRow(group.id)).discordRoleId])
    expect([...channels.keys()]).toEqual([(await groupRow(group.id)).discordChannelId])
  })

  it('are made for a national team, and for a project that is listed for everyone (Spec 17.2)', async () => {
    const team = await createGroup({ kind: 'national_team' })
    const carrying = [
      team,
      await createGroup({ kind: 'quest', byApplication: false }),
      await createGroup({ kind: 'collab' }),
    ]
    for (const group of carrying) {
      expect(await ensureGroupDiscord(group.id)).toBe(true)
      expect((await groupRow(group.id)).discordRoleId).not.toBeNull()
    }
    expect(roles.size).toBe(1 + carrying.length)
  })

  it('are not made for a local group, forming or established, a team’s project, an unlisted one, a quest nobody joins or a vacancy', async () => {
    const team = await createGroup({ kind: 'national_team' })
    const without = [
      // Spec 17.3: a local group organizes where its people are.
      { kind: 'local_community', byApplication: false, zip: '28801' },
      { kind: 'local_group', zip: '29609' },
      // A team's project is talked about in its team's channel, listed or not.
      { kind: 'collab', teamId: team.id, listed: false },
      { kind: 'collab', teamId: team.id },
      { kind: 'quest', listed: false },
      { kind: 'quest', enrolls: 'everyone' },
      { kind: 'quest', enrolls: 'communities', listed: false },
      // Nor a template, which nobody is in, listed as a project before or not (since 2026-11-29).
      { kind: 'collab', template: true },
      { kind: 'vacancy' },
    ] as const
    for (const sort of without) {
      const group = await createGroup(sort)
      expect(await ensureGroupDiscord(group.id)).toBe(false)
    }
    expect(calls).toEqual([])
  })

  it('give the new role to members who are on Discord already', async () => {
    const person = await createPerson({ discordUserId: USER })
    members.set(USER, [])
    const group = await createGroup()
    await createMembership(person.id, group.id, 'member')

    await ensureGroupDiscord(group.id)

    expect(members.get(USER)).toEqual([(await groupRow(group.id)).discordRoleId])
  })

  it('are not made for a local group once it is created, nor once it becomes established (Spec 17.3)', async () => {
    const admin = await createPerson({ isAdmin: true })
    const person = await createPerson({ discordUserId: USER, zip: '28804', state: 'NC' })
    members.set(USER, [])
    const community = (await createCommunity(person, { town: 'Asheville', description: '' }))!

    expect(await ensureGroupDiscord(community.id)).toBe(false)
    expect(await requestLocalGroup(person, community.slug, person.id, 'Two tables.')).toBe(true)
    const request = await prisma.request.findFirstOrThrow({ where: { groupId: community.id } })
    expect(await decideGroupRequest(admin, request.id, 'accepted')).not.toBeNull()
    await syncGroupLogged(community.id)

    expect(await groupRow(community.id)).toMatchObject({
      kind: 'local_group',
      discordRoleId: null,
      discordChannelId: null,
    })
    expect(calls.filter((call) => !call.startsWith('GET'))).toEqual([])
    expect(members.get(USER)).toEqual([])
  })

  it('stay with a local group that has them from before, with its members’ roles, through a Save, a new lead and npm run discord-sync (Spec 17.4)', async () => {
    const [ROLE, CHANNEL] = ['500000000000000007', '600000000000000007']
    roles.add(ROLE)
    channels.set(CHANNEL, {
      id: CHANNEL,
      guild_id: GUILD,
      name: 'washington-dc',
      type: 0,
      parent_id: LOCAL,
      last_message_id: '1',
      overwrites: { [GUILD]: { type: 0, allow: '0', deny: '1024' } },
    })
    const group = await createGroup({
      kind: 'local_group',
      zip: '20001',
      discordRoleId: ROLE,
      discordChannelId: CHANNEL,
    })
    const member = await createPerson({ discordUserId: USER })
    await createMembership(member.id, group.id, 'member')
    members.set(USER, [OTHER_ROLE])
    const kept = structuredClone(channels.get(CHANNEL))

    // An admin's Save: what it carries, it has; nothing is made.
    expect(await ensureGroupDiscord(group.id)).toBe(true)
    // A new lead, who is on Discord: the group's role, as before.
    const LEAD = '800000000000000009'
    const lead = await createPerson({ discordUserId: LEAD })
    members.set(LEAD, [])
    await createMembership(lead.id, group.id, 'member')
    await prisma.group.update({ where: { id: group.id }, data: { leadId: lead.id } })
    await syncGroupLogged(group.id)
    // npm run discord-sync: it counts among what carries a role, and its members hold it.
    expect(await syncEverything()).toEqual({ groups: 1, people: 2, failed: [] })

    expect(await groupRow(group.id)).toMatchObject({
      discordRoleId: ROLE,
      discordChannelId: CHANNEL,
    })
    expect([...roles].sort()).toEqual([OTHER_ROLE, ROLE].sort())
    expect([...channels.keys()]).toEqual([CHANNEL])
    expect(channels.get(CHANNEL)).toEqual(kept)
    expect(members.get(USER)).toEqual([OTHER_ROLE, ROLE])
    expect(members.get(LEAD)).toEqual([ROLE])

    // Where its channel is gone (deleted on Discord), none is made in its place.
    channels.delete(CHANNEL)
    expect(await ensureGroupDiscord(group.id)).toBe(true)
    expect(channels.size).toBe(0)
  })
})

describe('a project that is listed, and one that is listed no more (Spec 17)', () => {
  it('gets its role and channel once it is listed, and its members the role', async () => {
    const person = await createPerson({ discordUserId: USER })
    members.set(USER, [OTHER_ROLE])
    const project = await createGroup({ kind: 'collab', byApplication: false, listed: false })
    await createMembership(person.id, project.id, 'member')
    await syncGroupLogged(project.id)
    expect((await groupRow(project.id)).discordRoleId).toBeNull()
    expect(members.get(USER)).toEqual([OTHER_ROLE])

    // An admin accepts its request to be listed, or ticks Listed in its Manage.
    await prisma.group.update({ where: { id: project.id }, data: { listed: true } })
    await syncGroupLogged(project.id)
    const { discordRoleId, discordChannelId } = await groupRow(project.id)
    expect(channels.get(discordChannelId!)?.name).toBe(project.slug)
    expect(members.get(USER)).toEqual([OTHER_ROLE, discordRoleId])

    // Unlisted again: it carries no role, and its members lose it; the channel stays.
    await prisma.group.update({ where: { id: project.id }, data: { listed: false } })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(channels.has(discordChannelId!)).toBe(true)
    // Listed once more, whoever joined in between gets the role it had.
    await prisma.group.update({ where: { id: project.id }, data: { listed: true } })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE, discordRoleId])
    expect(roles.size).toBe(2)

    // Made a template in its Manage, which nobody is in (since 2026-11-29): not while its member
    // is in it, who keeps the role; once they have left, which takes the role away, its listing
    // stays as it was, and carries nothing until it is no template again; the channel stays.
    const admin = await createPerson({ isAdmin: true })
    expect(await updateSettings(admin, project.id, { template: true })).toBe('has-people')
    expect(members.get(USER)).toEqual([OTHER_ROLE, discordRoleId])
    expect(await leave(person, project.slug, 'member')).not.toBeNull()
    await syncRoles(person.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(await updateSettings(admin, project.id, { template: true })).toMatchObject({
      template: true,
    })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect(channels.has(discordChannelId!)).toBe(true)
    // No template again, it carries its role and channel again, with nobody in it to hold them.
    await updateSettings(admin, project.id, { template: false })
    await syncGroupLogged(project.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
    expect((await groupRow(project.id)).discordRoleId).toBe(discordRoleId)
    expect(roles.size).toBe(2)
  })
})

describe('npm run discord-sync', () => {
  it('brings Discord up to the hub, for v2’s kinds: what carries a role gets it, and people the roles of what they are in', async () => {
    const person = await createPerson({ discordUserId: USER })
    const team = await createGroup({ kind: 'national_team', slug: 'comms' })
    const community = await createGroup({
      kind: 'local_community',
      byApplication: false,
      slug: 'asheville',
    })
    const listed = await createGroup({ kind: 'collab', byApplication: false, slug: 'merch' })
    const unlisted = await createGroup({ kind: 'collab', listed: false, slug: 'a-talk' })
    const ofTeam = await createGroup({ kind: 'collab', listed: false, teamId: team.id })
    const start = await createGroup({ kind: 'quest', enrolls: 'everyone', slug: 'get-started' })
    // Listed once, and no more: its role is still the hub's, and nobody's to hold.
    const once = await createGroup({
      kind: 'quest',
      listed: false,
      discordRoleId: '500000000000000001',
    })
    for (const group of [team, listed, unlisted, ofTeam, once]) {
      await createMembership(person.id, group.id, 'member')
    }
    members.set(USER, [OTHER_ROLE, '500000000000000001'])

    expect(await syncEverything()).toEqual({ groups: 2, people: 1, failed: [] })

    const role = async (group: { id: string }) => (await groupRow(group.id)).discordRoleId
    for (const group of [team, listed]) expect(await role(group)).not.toBeNull()
    // Spec 17.3: a local group gets none.
    for (const group of [community, unlisted, ofTeam, start]) expect(await role(group)).toBeNull()
    expect([...channels.values()].map(({ name }) => name).sort()).toEqual(['comms', 'merch'])
    expect(members.get(USER)).toEqual([OTHER_ROLE, await role(team), await role(listed)])

    // Run again, it changes nothing; out of the hub, the memberships have ended, and the roles go.
    const before = calls.filter((call) => !call.startsWith('GET')).length
    expect(await syncEverything()).toEqual({ groups: 2, people: 1, failed: [] })
    expect(calls.filter((call) => !call.startsWith('GET'))).toHaveLength(before)
    await prisma.membership.deleteMany({ where: { userId: person.id } })
    await syncEverything()
    expect(members.get(USER)).toEqual([OTHER_ROLE])
  })
})

describe('tying an existing channel', () => {
  it('makes it the group’s, private to its role, and deletes the empty one the hub had made', async () => {
    const group = await createGroup({ slug: 'op-eds' })
    await ensureGroupDiscord(group.id)
    const made = (await groupRow(group.id)).discordChannelId!
    channels.set('600000000000000001', {
      id: '600000000000000001',
      guild_id: GUILD,
      name: 'write-to-newspapers',
      type: 0,
      last_message_id: '5',
      overwrites: {},
    })

    expect(await tieChannel(group.id, '600000000000000001')).toBe(true)

    const row = await groupRow(group.id)
    expect(row.discordChannelId).toBe('600000000000000001')
    expect(channels.get('600000000000000001')!.overwrites[row.discordRoleId!]).toBeDefined()
    expect(channels.has(made)).toBe(false)
  })

  it('changes nothing of a channel that is the group’s already: one opened by hand stays open', async () => {
    const group = await createGroup({ slug: 'op-eds' })
    channels.set('600000000000000001', {
      id: '600000000000000001',
      guild_id: GUILD,
      name: 'write-to-newspapers',
      type: 0,
      last_message_id: '5',
      overwrites: {},
    })
    await tieChannel(group.id, '600000000000000001')
    const { overwrites } = channels.get('600000000000000001')!
    expect(overwrites[GUILD]).toEqual({ type: 0, allow: '0', deny: '1024' })
    // On Discord, an admin of the server opens it to everyone: the @everyone overwrite goes.
    delete overwrites[GUILD]

    expect(await tieChannel(group.id, '600000000000000001')).toBe(true)

    expect(overwrites[GUILD]).toBeUndefined()
    expect((await groupRow(group.id)).discordChannelId).toBe('600000000000000001')
  })

  it('keeps a channel somebody wrote in', async () => {
    const group = await createGroup({ slug: 'op-eds' })
    await ensureGroupDiscord(group.id)
    const made = (await groupRow(group.id)).discordChannelId!
    channels.get(made)!.last_message_id = '9'
    channels.set('600000000000000001', {
      id: '600000000000000001',
      guild_id: GUILD,
      name: 'x',
      type: 15,
      last_message_id: null,
      overwrites: {},
    })

    await tieChannel(group.id, '600000000000000001')

    expect(channels.has(made)).toBe(true)
  })

  it('works for a group that has no role yet, without making a channel of its own', async () => {
    const group = await createGroup()
    channels.set('600000000000000001', {
      id: '600000000000000001',
      guild_id: GUILD,
      name: 'x',
      type: 0,
      last_message_id: null,
      overwrites: {},
    })

    expect(await tieChannel(group.id, '600000000000000001')).toBe(true)

    expect([...channels.keys()]).toEqual(['600000000000000001'])
    expect((await groupRow(group.id)).discordRoleId).not.toBeNull()
  })

  it('refuses a channel of another server, a voice channel and one that does not exist', async () => {
    const group = await createGroup()
    channels.set('600000000000000001', {
      id: '600000000000000001',
      guild_id: '1',
      name: 'x',
      type: 0,
      last_message_id: null,
      overwrites: {},
    })
    channels.set('600000000000000002', {
      id: '600000000000000002',
      guild_id: GUILD,
      name: 'x',
      type: 2,
      last_message_id: null,
      overwrites: {},
    })
    for (const id of ['600000000000000001', '600000000000000002', '600000000000000003']) {
      expect(await tieChannel(group.id, id)).toBe('unknown-channel')
    }
    expect((await groupRow(group.id)).discordChannelId).toBeNull()
  })

  it('reads an id or a link', () => {
    expect(channelIdOf('600000000000000001')).toBe('600000000000000001')
    expect(channelIdOf(`https://discord.com/channels/${GUILD}/600000000000000001`)).toBe(
      '600000000000000001',
    )
    expect(channelIdOf('#town-halls')).toBeNull()
  })

  const existing = (id: string, name: string): Channel => ({
    id,
    guild_id: GUILD,
    name,
    type: 0,
    last_message_id: null,
    overwrites: {},
  })

  it('says why a channel that was typed is not taken: a name, no such channel, Discord failing', async () => {
    const group = await createGroup()
    channels.set('600000000000000001', existing('600000000000000001', 'write-to-newspapers'))

    expect(await tieTypedChannel(group.id, '')).toBeNull()
    expect(await tieTypedChannel(group.id, 'write-to-newspapers')).toBe('channel-format')
    expect(calls).toEqual([])
    expect(await tieTypedChannel(group.id, '600000000000000009')).toBe('unknown-channel')
    expect((await groupRow(group.id)).discordChannelId).toBeNull()

    expect(
      await tieTypedChannel(group.id, `https://discord.com/channels/${GUILD}/600000000000000001`),
    ).toBeNull()
    expect((await groupRow(group.id)).discordChannelId).toBe('600000000000000001')

    setDiscordFetch(() => Promise.reject(new Error('no network')))
    expect(await tieTypedChannel(group.id, '600000000000000002')).toBe('discord')
    expect((await groupRow(group.id)).discordChannelId).toBe('600000000000000001')
  })

  it('names a channel as the server does, and not at all when Discord does not say', async () => {
    channels.set('600000000000000001', existing('600000000000000001', 'write-to-newspapers'))

    expect(await channelNameOf('600000000000000001')).toBe('write-to-newspapers')
    expect(await channelNameOf('600000000000000002')).toBeNull()
    setDiscordFetch(() => Promise.reject(new Error('no network')))
    expect(await channelNameOf('600000000000000001')).toBeNull()
  })
})

describe('Connect Discord', () => {
  it('links the account and adds the person to the server with the roles of their groups', async () => {
    const person = await createPerson()
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    const other = await createGroup({ discordRoleId: '500000000000000002' })
    await createMembership(person.id, group.id, 'member')
    await createMembership(person.id, other.id, 'pending')

    expect(await connectDiscord(person, 'code')).toBe('connected')

    expect(await prisma.user.findUniqueOrThrow({ where: { id: person.id } })).toMatchObject({
      discordUserId: USER,
      discordName: 'jo_d',
    })
    expect(members.get(USER)).toEqual(['500000000000000001'])
  })

  it('gives one who is on the server already the roles, and leaves their others alone', async () => {
    const person = await createPerson()
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    await createGroup({ discordRoleId: '500000000000000002' })
    await createMembership(person.id, group.id, 'member')
    members.set(USER, [OTHER_ROLE, '500000000000000002'])

    await connectDiscord(person, 'code')

    expect(members.get(USER)).toEqual([OTHER_ROLE, '500000000000000001'])
  })

  it('links no account that another person has linked', async () => {
    await createPerson({ discordUserId: USER })
    const person = await createPerson()

    expect(await connectDiscord(person, 'code')).toBe('taken')
    expect(members.has(USER)).toBe(false)
  })

  it('takes the hub’s roles from the account the person had connected before', async () => {
    const before = '800000000000000002'
    const person = await createPerson({ discordUserId: before, discordName: 'jo_before' })
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    await createMembership(person.id, group.id, 'member')
    members.set(before, [OTHER_ROLE, '500000000000000001'])

    expect(await connectDiscord(person, 'code')).toBe('connected')

    expect(members.get(before)).toEqual([OTHER_ROLE])
    expect(members.get(USER)).toEqual(['500000000000000001'])
  })

  it('leaves the account they had its roles when the other one is somebody else’s', async () => {
    const before = '800000000000000002'
    await createPerson({ discordUserId: USER })
    const person = await createPerson({ discordUserId: before })
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    await createMembership(person.id, group.id, 'member')
    members.set(before, ['500000000000000001'])

    expect(await connectDiscord(person, 'code')).toBe('taken')

    expect(members.get(before)).toEqual(['500000000000000001'])
    expect((await prisma.user.findUniqueOrThrow({ where: { id: person.id } })).discordUserId).toBe(
      before,
    )
  })
})

describe('the roles follow the memberships', () => {
  it('adds the role of an acceptance and takes away that of an Undo', async () => {
    const person = await createPerson({ discordUserId: USER })
    const group = await createGroup({ discordRoleId: '500000000000000001' })
    const membership = await createMembership(person.id, group.id, 'member')
    members.set(USER, [OTHER_ROLE])

    await syncRoles(person.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE, '500000000000000001'])

    await prisma.membership.update({ where: { id: membership.id }, data: { status: 'pending' } })
    await syncRoles(person.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
  })

  it('does nothing for one who has not connected or has left the server', async () => {
    const person = await createPerson()
    await syncRoles(person.id)
    const gone = await createPerson({ discordUserId: USER })
    await syncRoles(gone.id)
    expect(calls).toEqual([`GET /guilds/${GUILD}/members/${USER}`])
  })
})

describe('Spec 17 as a whole: one volunteer’s way through the hub', () => {
  it('gives the roles of what carries one, as each part of the hub begins and ends a membership', async () => {
    // What each step's action does: the data function, then the call to Discord in its `after()`.
    const admin = await createPerson({ isAdmin: true })
    const lead = await createPerson()
    const laura = await createPerson({ zip: '28804', state: 'NC' })
    members.set(USER, [OTHER_ROLE])
    const roleOf = async (id: string) => (await groupRow(id)).discordRoleId!
    const held = () =>
      members
        .get(USER)!
        .filter((role) => role !== OTHER_ROLE)
        .sort()

    // Anyone in the hub connects; nothing of the hub carries a role for her yet.
    expect(await connectDiscord(laura, 'code')).toBe('connected')
    expect(held()).toEqual([])

    // She creates a local group, a forming one: it gets no role or channel (Spec 17.3).
    const community = (await createCommunity(laura, { town: 'Asheville', description: '' }))!
    expect(await ensureGroupDiscord(community.id)).toBe(false)
    expect(held()).toEqual([])

    // A national team, added by an admin; its lead accepts her application: a trial team
    // member, with the role.
    const team = await createGroup({ kind: 'national_team', slug: 'comms', leadId: lead.id })
    await createMembership(lead.id, team.id, 'member')
    await ensureGroupDiscord(team.id)
    expect(await applyTo(laura, team.id, 'I write.')).not.toBeNull()
    const application = await prisma.membership.findFirstOrThrow({
      where: { userId: laura.id, groupId: team.id },
    })
    const decision = (await decide(lead, application.id, 'member'))!
    await syncRoles(decision.applicant.id)
    expect(
      (await prisma.membership.findUniqueOrThrow({ where: { id: application.id } })).trial,
    ).toBe(true)
    expect(held()).toEqual([await roleOf(team.id)])

    // A project listed for everyone gives its role; the team's own project none.
    const listed = await createGroup({ kind: 'collab', byApplication: false, slug: 'merch' })
    await ensureGroupDiscord(listed.id)
    const ofTeam = await createGroup({
      kind: 'collab',
      byApplication: false,
      listed: false,
      teamId: team.id,
      slug: 'newsletter',
    })
    for (const slug of ['merch', 'newsletter']) {
      expect(await joinOpen(laura, slug)).not.toBeNull()
      await syncRoles(laura.id)
    }
    expect((await groupRow(ofTeam.id)).discordRoleId).toBeNull()
    const two = [team, listed]
    expect(held()).toEqual((await Promise.all(two.map(({ id }) => roleOf(id)))).sort())

    // Her group becomes established: still without a role or channel, and hers are as they were.
    expect(await requestLocalGroup(laura, community.slug, laura.id, 'Two tables.')).toBe(true)
    const request = await prisma.request.findFirstOrThrow({ where: { groupId: community.id } })
    expect(await decideGroupRequest(admin, request.id, 'accepted')).not.toBeNull()
    await syncGroupLogged(community.id)
    expect(await groupRow(community.id)).toMatchObject({
      kind: 'local_group',
      discordRoleId: null,
      discordChannelId: null,
    })
    expect(held()).toEqual((await Promise.all(two.map(({ id }) => roleOf(id)))).sort())

    // She leaves the national team: its role goes, and with it its project.
    expect(await leave(laura, 'comms', 'member')).not.toBeNull()
    await syncRoles(laura.id)
    expect(held()).toEqual([await roleOf(listed.id)])

    // Taken out of the hub, she holds none of the hub's roles; the server's others stay.
    // (A lead hands the group over first.)
    await prisma.group.update({ where: { id: community.id }, data: { leadId: lead.id } })
    expect(await takeOut(admin, laura.id)).toBe(true)
    await syncRoles(laura.id)
    expect(members.get(USER)).toEqual([OTHER_ROLE])
  })
})
