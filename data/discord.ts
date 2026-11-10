import type { Person } from './people'
import { prisma } from './prisma'

// What the hub keeps of Discord (Spec 23): a person's Discord account, a group's channel and
// role. lib/discord.ts talks to Discord and calls these; the functions without a `Person` are
// the bot's own work after an action that its rule has allowed (an acceptance, an Undo, an
// admin's Add or Save), like the newsletter's flag.

/** The kinds that have a Discord channel and role: Quick actions and vacancies have none. */
export const WITH_DISCORD = ['stream', 'local_group'] as const

/** Rule 15: whether the person may connect Discord: a member of a stream or a local group. */
export async function canConnectDiscord(person: Person): Promise<boolean> {
  const count = await prisma.membership.count({
    where: { userId: person.id, status: 'member', group: { kind: { in: [...WITH_DISCORD] } } },
  })
  return count > 0
}

/**
 * Rule 15: links a Discord account to the person, by its id and name. 'taken', changing
 * nothing, if another person in the hub has linked it.
 */
export async function linkDiscord(
  person: Person,
  discordUserId: string,
  discordName: string,
): Promise<'linked' | 'taken'> {
  const other = await prisma.user.findFirst({
    where: { discordUserId, id: { not: person.id } },
    select: { id: true },
  })
  if (other) return 'taken'
  await prisma.user.update({ where: { id: person.id }, data: { discordUserId, discordName } })
  return 'linked'
}

/**
 * A person's Discord account, the roles of the streams and local groups they are a member of
 * (`wanted`), and every role the hub manages (`managed`): the others on the server it leaves
 * alone. Null if the person has not connected Discord.
 */
export async function discordRolesOf(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      discordUserId: true,
      memberships: {
        where: { status: 'member', group: { kind: { in: [...WITH_DISCORD] } } },
        select: { group: { select: { discordRoleId: true } } },
      },
    },
  })
  if (!user?.discordUserId) return null
  const groups = await prisma.group.findMany({
    where: { discordRoleId: { not: null } },
    select: { discordRoleId: true },
  })
  const ids = (rows: { discordRoleId: string | null }[]) =>
    rows.flatMap(({ discordRoleId }) => (discordRoleId ? [discordRoleId] : []))
  return {
    discordUserId: user.discordUserId,
    wanted: ids(user.memberships.map(({ group }) => group)),
    managed: ids(groups),
  }
}

/** A group as the bot needs it; null if it does not exist. */
export function discordOfGroup(groupId: string) {
  return prisma.group.findUnique({
    where: { id: groupId },
    select: {
      id: true,
      kind: true,
      name: true,
      slug: true,
      leadId: true,
      discordChannelId: true,
      discordRoleId: true,
    },
  })
}

/** The group with this address, for the bot right after an admin added it. */
export function groupIdOf(slug: string) {
  return prisma.group.findUnique({ where: { slug }, select: { id: true } })
}

/** The people of a group who have connected Discord: whose roles follow a change to it. */
export async function connectedMembersOf(groupId: string): Promise<string[]> {
  const rows = await prisma.membership.findMany({
    where: { groupId, status: 'member', user: { discordUserId: { not: null } } },
    select: { userId: true },
  })
  return rows.map(({ userId }) => userId)
}

/** Stores a group's channel and role, of the two what it is given. */
export async function setGroupDiscord(
  groupId: string,
  ids: { discordChannelId?: string; discordRoleId?: string },
): Promise<void> {
  await prisma.group.updateMany({ where: { id: groupId }, data: ids })
}

/** For `npm run discord-sync`: every stream and local group, and everyone who connected. */
export async function everythingOnDiscord() {
  const groups = await prisma.group.findMany({
    where: { kind: { in: [...WITH_DISCORD] } },
    select: { id: true, slug: true },
  })
  const people = await prisma.user.findMany({
    where: { discordUserId: { not: null } },
    select: { id: true },
  })
  return { groups, people: people.map(({ id }) => id) }
}
