import type { Prisma } from '@/generated/prisma/client'
import { PROJECTS, TEAMS } from '@/lib/kinds'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, vetted } from './rules'

// What the hub keeps of Discord: a person's Discord account, a group's channel and role (from
// before 2026-12-01: nothing new goes on Discord). lib/discord.ts talks to Discord and calls
// these; the functions without a `Person` are the bot's own work after an action that its rule
// has allowed (an acceptance, an Undo, an admin's Save or Remove), like the newsletter's flag.

/**
 * What carries a Discord role and a private channel (the project ",create hub v2", Spec 17):
 * only what has its role from before 2026-12-01, a team, and a project while it is listed for
 * everyone and is no template. The one place that says so, as a filter; `carriesDiscord` in
 * lib/kinds.ts says the same of one group.
 */
export const WITH_DISCORD = {
  discordRoleId: { not: null },
  OR: [
    { kind: { in: [...TEAMS] } },
    { kind: { in: [...PROJECTS] }, listed: true, teamId: null, enrolls: null, template: false },
  ],
} satisfies Prisma.GroupWhereInput

/** What `carriesDiscord` in lib/kinds.ts asks of a group, besides its kind. */
export const CARRIES = {
  listed: true,
  teamId: true,
  enrolls: true,
  template: true,
  discordRoleId: true,
} satisfies Prisma.GroupSelect

/** Rule 15: whether the person may connect Discord: everyone in the hub, and nobody else. */
export function canConnectDiscord(person: Person): boolean {
  return inHub(person)
}

/**
 * Rule 15: links a Discord account to the person, by its id and name. 'taken', changing
 * nothing, if another person in the hub has linked it; and nothing changes for whoever is not
 * in the hub, whom `canConnectDiscord` has turned away before.
 */
export async function linkDiscord(
  person: Person,
  discordUserId: string,
  discordName: string,
): Promise<'linked' | 'taken'> {
  if (!inHub(person)) return 'taken'
  const other = await prisma.user.findFirst({
    where: { discordUserId, id: { not: person.id } },
    select: { id: true },
  })
  if (other) return 'taken'
  await prisma.user.update({ where: { id: person.id }, data: { discordUserId, discordName } })
  return 'linked'
}

/**
 * A person's Discord account, the roles of what they are a member of, of what carries one
 * (`wanted`), and every role the hub manages (`managed`): the others on the server it leaves
 * alone. Null if the person has not connected Discord. Rule 15: whom no human let in wants
 * none, whatever they are a member of (`vetted`): a member since before v2 of a project
 * anybody joins, which carries a role once it is listed, who has only signed up or applied.
 */
export async function discordRolesOf(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      discordUserId: true,
      standing: true,
      memberships: {
        where: { status: 'member', group: WITH_DISCORD },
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
    wanted: vetted(user) ? ids(user.memberships.map(({ group }) => group)) : [],
    managed: ids(groups),
  }
}

/** A group's Discord role, for removing it with the group; null if it does not exist. */
export function discordOfGroup(groupId: string) {
  return prisma.group.findUnique({ where: { id: groupId }, select: { discordRoleId: true } })
}

/** The people of a group who have connected Discord: whose roles follow a change to it. */
export async function connectedMembersOf(groupId: string): Promise<string[]> {
  const rows = await prisma.membership.findMany({
    where: { groupId, status: 'member', user: { discordUserId: { not: null } } },
    select: { userId: true },
  })
  return rows.map(({ userId }) => userId)
}

/** For `npm run discord-sync`: everyone who connected Discord. */
export async function everyoneOnDiscord(): Promise<string[]> {
  const people = await prisma.user.findMany({
    where: { discordUserId: { not: null } },
    select: { id: true },
  })
  return people.map(({ id }) => id)
}
