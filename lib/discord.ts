import {
  connectedMembersOf,
  discordOfGroup,
  discordRolesOf,
  everythingOnDiscord,
  linkDiscord,
  setGroupDiscord,
} from '@/data/discord'
import type { Person } from '@/data/people'
import { env } from './env'
import { carriesDiscord, isLocal } from './kinds'

// Discord (Spec 23). Nobody is on PFP's volunteer server before an acceptance, and the hub is
// the only way in: "Connect Discord" (app/api/discord/) sends a member through Discord's
// consent screen (`identify` + `guilds.join`), and the bot adds them to the server with the
// roles of what they are in, of what carries one: a national team, a project that is listed
// for everyone, a local group that has its role from before 2026-11-24 (lib/kinds.ts,
// `carriesDiscord`). Each of those has a role and a private channel only that role (and the
// server's admins) sees; the bot makes them for all but a local group, which gets none. The roles follow the memberships:
// `syncRoles` after an acceptance, an Undo, a newly named lead; a group that is removed takes
// its role with it. The bot only ever adds or removes the roles the hub made; the others on
// the server it leaves alone. Discord never signs anybody in, and the hub keeps no token.
//
// Nothing here may fail what a person did in the hub: the actions call these after their
// response (`after()`), and a failure is logged. Without the four DISCORD_* variables
// Discord is off and every function here does nothing.

const API = 'https://discord.com/api/v10'
const TIMEOUT_MS = 10_000
const VIEW_CHANNEL = 1n << 10n
const MANAGE_CHANNELS = 1n << 4n
/** The channel kinds a group's channel may be: text, announcement, forum. */
const CHANNEL_TYPES = [0, 5, 15]
/** A category, which holds channels. */
const CATEGORY = 4

type Fetch = typeof fetch
let fetcher: Fetch = (...args) => fetch(...args)

/** Replaces the HTTP client (tests); `undefined` restores `fetch`. */
export function setDiscordFetch(next: Fetch | undefined): void {
  fetcher = next ?? ((...args) => fetch(...args))
}

export class DiscordError extends Error {
  constructor(
    readonly status: number,
    what: string,
  ) {
    super(`Discord answered ${status} to ${what}`)
  }
}

/** One call to Discord's API as the bot (or with `token`, as a person); waits out one 429. */
async function call<T = unknown>(
  method: string,
  path: string,
  {
    body,
    token,
    allow = [],
    timeoutMs = TIMEOUT_MS,
  }: { body?: unknown; token?: string; allow?: number[]; timeoutMs?: number } = {},
): Promise<{ status: number; data: T }> {
  const config = env.discord
  if (!config) throw new Error('Discord is off')
  for (let attempt = 0; ; attempt++) {
    const response = await fetcher(`${API}${path}`, {
      method,
      headers: {
        Authorization: token ? `Bearer ${token}` : `Bot ${config.botToken}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const data = (await response.json().catch(() => null)) as T
    if (response.status === 429 && attempt === 0) {
      const wait = Number((data as { retry_after?: number } | null)?.retry_after ?? 1)
      await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 5) * 1000))
      continue
    }
    if (!response.ok && !allow.includes(response.status)) {
      throw new DiscordError(response.status, `${method} ${path.replace(/\d{6,}/g, ':id')}`)
    }
    return { status: response.status, data }
  }
}

/** Whether the hub has its Discord application: without it no page offers Discord. */
export function discordOn(): boolean {
  return env.discord !== null
}

/** Whether a group has a Discord role and channel: it carries them, and Discord is on. */
export function discordFor(group: Parameters<typeof carriesDiscord>[0]): boolean {
  return discordOn() && carriesDiscord(group)
}

/** Where Discord sends a person back after its consent screen. */
export function callbackUrl(): string {
  return `${env.BETTER_AUTH_URL}/api/discord/callback`
}

/** Discord's consent screen for the hub: identify the person, let the bot add them. */
export function authorizeUrl(state: string): string {
  const config = env.discord
  if (!config) throw new Error('Discord is off')
  const query = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: callbackUrl(),
    response_type: 'code',
    scope: 'identify guilds.join',
    state,
    prompt: 'none',
  })
  return `https://discord.com/oauth2/authorize?${query}`
}

/**
 * #local-organizing on the volunteer server: the one channel of everyone who organizes where
 * they live, open to everyone on the server. A local group's page shows its members who have
 * connected the way to it, below the group's own channel where it has one
 * (components/team-view.tsx). The channel was made on the server by
 * hand, and the hub does nothing to it: this is its id there.
 */
export const LOCAL_ORGANIZING = { name: 'Local organizing', channelId: '1573469481710256279' }

/** A channel in Discord's app and on the web; without one, the server. */
export function discordLink(channelId: string | null): string {
  const guild = env.discord?.guildId ?? ''
  return `https://discord.com/channels/${guild}${channelId ? `/${channelId}` : ''}`
}

export type ConnectOutcome = 'connected' | 'taken'

/**
 * The end of "Connect Discord": takes Discord's code, links the account to the person and has
 * the bot add them to the server with their roles (or, already there, gives them the roles).
 * Throws if Discord refuses.
 */
export async function connectDiscord(person: Person, code: string): Promise<ConnectOutcome> {
  const config = env.discord
  if (!config) throw new Error('Discord is off')
  const response = await fetcher(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: callbackUrl(),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!response.ok) throw new DiscordError(response.status, 'the code')
  const { access_token: token } = (await response.json()) as { access_token: string }
  const { data: user } = await call<{ id: string; username: string }>('GET', '/users/@me', {
    token,
  })
  // Another account than the one they had connected: that one loses the hub's roles first, so
  // that a person holds them with one account at a time and loses them with it on an Undo.
  // If Discord fails here, nothing is linked yet and the person tries again.
  const linked = await discordRolesOf(person.id)
  const before = linked && linked.discordUserId !== user.id ? linked : null
  if (before) await setRoles(before.discordUserId, [], before.managed)
  if ((await linkDiscord(person, user.id, user.username)) === 'taken') {
    // They keep the account they had, and its roles.
    if (before) await setRoles(before.discordUserId, before.wanted, before.managed)
    return 'taken'
  }
  const roles = await discordRolesOf(person.id)
  // 201: added with the roles; 204: on the server already, and the roles are not touched.
  const { status } = await call('PUT', `/guilds/${config.guildId}/members/${user.id}`, {
    body: { access_token: token, roles: roles?.wanted ?? [] },
  })
  if (status === 204) await syncRoles(person.id)
  return 'connected'
}

/**
 * Gives a Discord account on the server the `wanted` ones of the roles the hub manages and
 * takes its others of them away. Does nothing for one who is not on the server (left it, or
 * was removed).
 */
async function setRoles(discordUserId: string, wanted: string[], managed: string[]) {
  const member = `/guilds/${env.discord!.guildId}/members/${discordUserId}`
  const { status, data } = await call<{ roles: string[] }>('GET', member, { allow: [404] })
  if (status === 404) return
  const has = new Set(data.roles)
  for (const role of wanted.filter((role) => !has.has(role))) {
    await call('PUT', `${member}/roles/${role}`)
  }
  const unwanted = managed.filter((role) => has.has(role) && !wanted.includes(role))
  for (const role of unwanted) await call('DELETE', `${member}/roles/${role}`)
}

/**
 * Gives the person on the server the roles of what they are a member of, of what carries one
 * (a team, a project that is listed for everyone), and takes away the hub's other roles. Does
 * nothing for one who has not connected Discord.
 */
export async function syncRoles(userId: string): Promise<void> {
  if (!env.discord) return
  const roles = await discordRolesOf(userId)
  if (roles) await setRoles(roles.discordUserId, roles.wanted, roles.managed)
}

/**
 * For deleting a person: the names of the hub's roles their Discord account holds on the
 * server, and with `remove` takes them away. Null if they have not connected Discord or are
 * not on the server. Throws if Discord is off or refuses.
 */
export async function hubRolesOnDiscord(
  userId: string,
  { remove }: { remove: boolean },
): Promise<string[] | null> {
  const config = env.discord
  if (!config) throw new Error('Discord is off: a DISCORD_* variable is not set')
  const roles = await discordRolesOf(userId)
  if (!roles) return null
  const member = `/guilds/${config.guildId}/members/${roles.discordUserId}`
  const { status, data } = await call<{ roles: string[] }>('GET', member, { allow: [404] })
  if (status === 404) return null
  const held = roles.managed.filter((role) => data.roles.includes(role))
  const { data: all } = await call<{ id: string; name: string }[]>(
    'GET',
    `/guilds/${config.guildId}/roles`,
  )
  const names = held.map((id) => all.find((role) => role.id === id)?.name ?? id)
  if (remove) await setRoles(roles.discordUserId, [], roles.managed)
  return names
}

/** `syncRoles` for each, logging instead of throwing: for the actions' `after()`. */
export async function syncRolesLogged(...userIds: string[]): Promise<void> {
  if (!discordOn()) return
  for (const userId of userIds) {
    try {
      await syncRoles(userId)
    } catch (error) {
      console.error('[discord] roles could not be updated', error)
    }
  }
}

/**
 * What makes a channel the group's: the bot and the role see it, @everyone does not. In this
 * order: once @everyone is shut out, a bot without its own overwrite cannot see the channel
 * any more, and so cannot change or delete it.
 */
async function privateOverwrites(roleId: string) {
  const config = env.discord!
  const { data: bot } = await call<{ id: string }>('GET', '/users/@me')
  return [
    { id: bot.id, type: 1, allow: VIEW_CHANNEL | MANAGE_CHANNELS, deny: 0n },
    { id: roleId, type: 0, allow: VIEW_CHANNEL, deny: 0n },
    { id: config.guildId, type: 0, allow: 0n, deny: VIEW_CHANNEL },
  ].map(({ allow, deny, ...overwrite }) => ({
    ...overwrite,
    allow: String(allow),
    deny: String(deny),
  }))
}

/** Makes an existing channel the group's (`privateOverwrites`), keeping its other overwrites. */
async function makePrivate(channelId: string, roleId: string): Promise<void> {
  for (const { id, ...overwrite } of await privateOverwrites(roleId)) {
    await call('PUT', `/channels/${channelId}/permissions/${id}`, { body: overwrite })
  }
}

// One run at a time for a group. An admin's Add and every Save of theirs ask for
// `ensureGroupDiscord`, and two runs at the same moment each find no role and make one: three
// roles and channels for one stream, on production on 2026-11-11. The runs that wait are kept
// on globalThis like the limits' counters: one line per group in this process, and the hub is
// one process. `npm run discord-sync` is another: do not run it while admins add groups.
const globalForDiscord = globalThis as unknown as { discordRuns?: Map<string, Promise<void>> }
const runs = (globalForDiscord.discordRuns ??= new Map<string, Promise<void>>())

/** Runs `work` once the runs before it for this group have ended, however they ended. */
function inTurn<Result>(groupId: string, work: () => Promise<Result>): Promise<Result> {
  const run = (runs.get(groupId) ?? Promise.resolve()).then(work)
  const ended = run.then(
    () => undefined,
    () => undefined,
  )
  runs.set(groupId, ended)
  void ended.then(() => {
    if (runs.get(groupId) === ended) runs.delete(groupId)
  })
  return run
}

/**
 * The server's category that the bot makes a channel in: that of the national teams and the
 * projects. "Local communities" holds what it made for local groups before 2026-11-24.
 */
const CATEGORY_NAME = 'projects'

/**
 * Makes a group's channel and returns its id: in the category "Projects", which is found on
 * the server by its name (capitals aside), and outside every category where the server has
 * none of that name or Discord refuses the channel there (a category holds 50 channels; one
 * the bot does not see). There it keeps the overwrites it is made with, whatever the
 * category's are. Only a new channel is placed: the bot moves none.
 */
async function makeChannel(channel: object): Promise<string> {
  const path = `/guilds/${env.discord!.guildId}/channels`
  const { data: all } = await call<{ id: string; type: number; name: string }[]>('GET', path)
  const category = all.find(
    (one) => one.type === CATEGORY && one.name.toLowerCase() === CATEGORY_NAME,
  )
  if (category) {
    const inside = await call<{ id: string }>('POST', path, {
      body: { ...channel, parent_id: category.id },
      allow: [400, 403, 404],
    })
    if (inside.status < 300) return inside.data.id
  }
  const { data } = await call<{ id: string }>('POST', path, { body: channel })
  return data.id
}

/**
 * Gives a group that carries them what it lacks of its role and its private channel (a new
 * one is named like its page's address: `makeChannel`). Returns false for a group that has
 * none (a local group without a role from before, a team's project, an unlisted one, a quest
 * nobody joins, a vacancy) or does not exist. A local group that has its role keeps what it
 * has, and gets nothing made, also where its channel is gone (Spec 17.3). Throws if Discord
 * refuses.
 */
export function ensureGroupDiscord(groupId: string): Promise<boolean> {
  return inTurn(groupId, () => ensure(groupId))
}

async function ensure(groupId: string): Promise<boolean> {
  const config = env.discord
  const group = await discordOfGroup(groupId)
  if (!config || !group || !carriesDiscord(group)) return false
  if (isLocal(group.kind)) return true
  let roleId = group.discordRoleId
  if (!roleId) {
    const { data } = await call<{ id: string }>('POST', `/guilds/${config.guildId}/roles`, {
      body: { name: group.name.slice(0, 100), permissions: '0', mentionable: true },
    })
    roleId = data.id
    await setGroupDiscord(groupId, { discordRoleId: roleId })
  }
  const channel = group.discordChannelId
    ? (await call('GET', `/channels/${group.discordChannelId}`, { allow: [404] })).status
    : 404
  if (channel === 404) {
    const made = await makeChannel({
      name: group.slug,
      type: 0,
      // Private from its first moment.
      permission_overwrites: await privateOverwrites(roleId),
    })
    await setGroupDiscord(groupId, { discordChannelId: made })
  }
  if (!group.discordRoleId) {
    // A new role: whoever is in the group and on Discord already gets it.
    for (const userId of await connectedMembersOf(groupId)) await syncRoles(userId)
  }
  return true
}

/** `ensureGroupDiscord`, logging instead of throwing. */
export async function ensureGroupDiscordLogged(groupId: string): Promise<void> {
  if (!discordOn()) return
  try {
    await ensureGroupDiscord(groupId)
  } catch (error) {
    console.error('[discord] a group’s channel and role could not be made', error)
  }
}

/** A channel by its id or its link (https://discord.com/channels/<server>/<channel>). */
export function channelIdOf(typed: string): string | null {
  const match =
    /^(?:https:\/\/(?:\w+\.)?discord(?:app)?\.com\/channels\/\d{17,20}\/)?(\d{17,20})\/?$/.exec(
      typed.trim(),
    )
  return match ? match[1] : null
}

/**
 * An admin ties an existing channel of the server to what carries one (Town halls, Op-eds),
 * in place of the one it had: the channel becomes private to the group's role. The
 * one it had goes if the hub made it and nobody has written in it. 'unknown-channel' if the
 * server has no such channel, false for a group without Discord; throws if Discord refuses.
 */
export function tieChannel(
  groupId: string,
  channelId: string,
): Promise<true | false | 'unknown-channel'> {
  return inTurn(groupId, () => tie(groupId, channelId))
}

async function tie(groupId: string, channelId: string): Promise<true | false | 'unknown-channel'> {
  const config = env.discord
  if (!config) return false
  const found = await call<{ guild_id?: string; type: number }>('GET', `/channels/${channelId}`, {
    allow: [403, 404],
  })
  if (
    found.status !== 200 ||
    found.data.guild_id !== config.guildId ||
    !CHANNEL_TYPES.includes(found.data.type)
  ) {
    return 'unknown-channel'
  }
  const group = await discordOfGroup(groupId)
  if (!group || !carriesDiscord(group)) return false
  if (group.discordChannelId === channelId) return true
  if (!group.discordRoleId) {
    // The role first, and with it no channel of its own: the tied one is.
    await setGroupDiscord(groupId, { discordChannelId: channelId })
    await ensure(groupId)
  }
  const { discordRoleId: roleId } = (await discordOfGroup(groupId))!
  await makePrivate(channelId, roleId!)
  await setGroupDiscord(groupId, { discordChannelId: channelId })
  if (group.discordChannelId) await dropIfUnused(group.discordChannelId, group.slug)
  return true
}

/** Deletes a channel the hub made (named like the group's address) that nobody wrote in. */
async function dropIfUnused(channelId: string, slug: string): Promise<void> {
  const { status, data } = await call<{ name: string; last_message_id: string | null }>(
    'GET',
    `/channels/${channelId}`,
    { allow: [404] },
  )
  if (status === 200 && data.name === slug && !data.last_message_id) {
    await call('DELETE', `/channels/${channelId}`)
  }
}

/**
 * A group that leaves the hub takes its role along, and with it the access to its channel:
 * the channel stays, visible to the server's admins only, for them to delete or keep.
 */
export async function dropGroupRoleLogged(roleId: string | null): Promise<void> {
  const config = env.discord
  if (!config || !roleId) return
  try {
    await call('DELETE', `/guilds/${config.guildId}/roles/${roleId}`, { allow: [404] })
  } catch (error) {
    console.error('[discord] a removed group’s role could not be deleted', error)
  }
}

/**
 * After what a group carries of Discord may have changed (Spec 17): a project that was listed
 * for everyone, or is no longer; a forming local group that became established, which gets
 * nothing made. It gets the role and channel it lacks, if it carries them and is no local
 * group; either way its members' roles follow.
 */
export async function syncGroupLogged(groupId: string): Promise<void> {
  if (!discordOn()) return
  await ensureGroupDiscordLogged(groupId)
  await syncRolesLogged(...(await connectedMembersOf(groupId)))
}

/**
 * `npm run discord-sync`: brings Discord up to the hub. Everything that carries a role and a
 * channel (Spec 17: a national team, and every project that is listed for everyone) gets what
 * it lacks of them, a local group with its role from before keeps what it has, and everyone who connected Discord the roles of what
 * they are a member of, of those, and loses the hub's other roles: those of a project that is
 * listed no more, of a team they left, of all of them once they are out of the hub. For when
 * Discord failed an action; safe to repeat. `failed` names what Discord refused.
 */
export async function syncEverything(): Promise<{
  groups: number
  people: number
  failed: string[]
}> {
  const { groups, people } = await everythingOnDiscord()
  const failed: string[] = []
  for (const { id, slug } of groups) {
    await ensureGroupDiscord(id).catch((error) => {
      failed.push(slug)
      console.error(`failed: ${slug}`, error)
    })
  }
  for (const id of people) {
    await syncRoles(id).catch((error) => {
      failed.push(`person ${id}`)
      console.error(`failed: person ${id}`, error)
    })
  }
  return { groups: groups.length, people: people.length, failed }
}

/** After a lead was named: the lead, a member now, gets the group's role. */
export async function syncLeadLogged(groupId: string): Promise<void> {
  if (!discordOn()) return
  const group = await discordOfGroup(groupId)
  if (group?.leadId) await syncRolesLogged(group.leadId)
}

/**
 * The channel an admin named in Manage's "Discord channel" field, by its link or its id: the
 * bot ties it to the group (`tieChannel`). Why it was not taken, for the form to say:
 * 'channel-format' for what is neither a link nor an id (a channel's name, say),
 * 'unknown-channel', or 'discord' when Discord fails. Null when it was taken, and for an
 * empty field, which changes nothing.
 */
export async function tieTypedChannel(
  groupId: string,
  typed: string,
): Promise<'channel-format' | 'unknown-channel' | 'discord' | null> {
  if (!typed) return null
  const channelId = channelIdOf(typed)
  if (!channelId) return 'channel-format'
  try {
    return (await tieChannel(groupId, channelId)) === 'unknown-channel' ? 'unknown-channel' : null
  } catch (error) {
    console.error('[discord] a channel could not be tied', error)
    return 'discord'
  }
}

/**
 * A channel's name on the server, for Manage, which shows a group's channel by it; null when
 * Discord does not say it in time (the page then links the channel without its name).
 */
export async function channelNameOf(channelId: string): Promise<string | null> {
  if (!env.discord) return null
  try {
    const { status, data } = await call<{ name?: string }>('GET', `/channels/${channelId}`, {
      allow: [403, 404],
      timeoutMs: 3000,
    })
    return (status === 200 && data.name) || null
  } catch (error) {
    // A warning: the page stands without the name. (An error logged while a page is rendered
    // also lands in the browser's console in development.)
    console.warn('[discord] a channel’s name could not be read:', (error as Error).message)
    return null
  }
}
