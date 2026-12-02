import { connectedMembersOf, discordRolesOf, everyoneOnDiscord, linkDiscord } from '@/data/discord'
import type { Person } from '@/data/people'
import { env } from './env'

// Discord (Spec 23). Nobody is on PFP's volunteer server before an acceptance, and the hub is
// the only way in: "Connect Discord" (app/api/discord/) sends a member through Discord's
// consent screen (`identify` + `guilds.join`), and the bot adds them to the server with the
// roles of what they are in, of what carries one: what has its role and its private channel
// from before 2026-12-01, a team, a project while it is listed for everyone (lib/kinds.ts,
// `carriesDiscord`). Nothing new goes on Discord since: the bot makes no role and no channel,
// and links none, and a new team or project talks in its channel in Messages. The roles follow
// the memberships: `syncRoles` after an acceptance, an Undo, a lead an admin made; a group that
// is removed takes its role with it. The bot only ever adds or removes the roles the hub made;
// the others on the server it leaves alone. Discord never signs anybody in, and the hub keeps
// no token.
//
// Nothing here may fail what a person did in the hub: the actions call these after their
// response (`after()`), and a failure is logged. Without the four DISCORD_* variables
// Discord is off and every function here does nothing.

const API = 'https://discord.com/api/v10'
const TIMEOUT_MS = 10_000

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
  { body, token, allow = [] }: { body?: unknown; token?: string; allow?: number[] } = {},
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
      signal: AbortSignal.timeout(TIMEOUT_MS),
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
 * After what a group carries of Discord may have changed (Spec 17): a project that has its role
 * from before and was listed for everyone again, or is no longer, or was made a template or no
 * more. Its members' roles follow; nothing is made.
 */
export async function syncGroupLogged(groupId: string): Promise<void> {
  if (!discordOn()) return
  await syncRolesLogged(...(await connectedMembersOf(groupId)))
}

/**
 * `npm run discord-sync`: brings the Discord roles up to the hub. Everyone who connected
 * Discord gets the roles of what they are a member of, of what carries one, and loses the
 * hub's other roles: those of a project that is listed no more, of a team they left, of all of
 * them once they are out of the hub. For when Discord failed an action; safe to repeat. It
 * makes no role and no channel. `failed` names whom Discord refused.
 */
export async function syncEverything(): Promise<{ people: number; failed: string[] }> {
  const people = await everyoneOnDiscord()
  const failed: string[] = []
  for (const id of people) {
    await syncRoles(id).catch((error) => {
      failed.push(`person ${id}`)
      console.error(`failed: person ${id}`, error)
    })
  }
  return { people: people.length, failed }
}

/**
 * Sends `content` to a person in a direct message from the bot (the alerts about the hub's
 * emails: lib/email-alerts.ts), mentioning nobody. Discord lets a bot write to whoever shares a
 * server with it, unless they turned off direct messages from that server's members. Throws if
 * Discord is off or refuses.
 */
export async function directMessage(discordUserId: string, content: string): Promise<void> {
  const { data: channel } = await call<{ id: string }>('POST', '/users/@me/channels', {
    body: { recipient_id: discordUserId },
  })
  await call('POST', `/channels/${channel.id}/messages`, {
    body: { content: content.slice(0, 2000), allowed_mentions: { parse: [] } },
  })
}
