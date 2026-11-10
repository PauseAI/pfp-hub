import type { Person } from './people'
import { prisma } from './prisma'
import { canManage, seesMemberContent } from './rules'

/** The group's lead and the person's own status in it: what rules 3 and 4 are decided on. */
async function standing(person: Person, groupId: string) {
  const group = await prisma.group.findUnique({
    where: { id: groupId },
    select: {
      kind: true,
      leadId: true,
      memberships: { where: { userId: person.id }, select: { status: true } },
    },
  })
  return (
    group && {
      kind: group.kind,
      leadId: group.leadId,
      membership: group.memberships[0]?.status ?? null,
    }
  )
}

/** Rule 2: what the person is in or has applied to, newest first. */
export function listOwnMemberships(person: Person) {
  return prisma.membership.findMany({
    where: { userId: person.id },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      status: true,
      applicationText: true,
      createdAt: true,
      decidedAt: true,
      group: { select: { id: true, kind: true, name: true, slug: true } },
    },
  })
}

/**
 * Rule 3: who is a member of a group, by name; null unless the person is one or manages it.
 * Quick actions, which everyone joins alone, shows its members to those who manage it only.
 */
export async function listMembers(person: Person, groupId: string) {
  const group = await standing(person, groupId)
  if (!group || !seesMemberContent(person, group, group.membership)) return null
  if (group.kind === 'quick_actions' && !canManage(person, group)) return null
  const members = await prisma.membership.findMany({
    where: { groupId, status: 'member' },
    orderBy: { user: { name: 'asc' } },
    select: { user: { select: { id: true, name: true } } },
  })
  return members.map(({ user }) => user)
}

/**
 * Rule 4: every membership of a group, oldest first: pending applications, members, the
 * rejected, each with what a lead reviews (Spec 17, 18). Null unless the person manages it.
 */
export async function listApplications(person: Person, groupId: string) {
  const group = await standing(person, groupId)
  if (!group || !canManage(person, group)) return null
  return prisma.membership.findMany({
    where: { groupId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      status: true,
      applicationText: true,
      createdAt: true,
      decidedAt: true,
      decidedBy: { select: { id: true, name: true } },
      user: {
        select: {
          id: true,
          name: true,
          zip: true,
          state: true,
          hours: true,
          about: true,
          discordName: true,
        },
      },
    },
  })
}

/**
 * Rule 7: joins Quick actions, at once and without an application. Anything else is joined
 * by an application its lead accepts: for a stream, a local group or a vacancy this returns
 * false and changes nothing.
 */
export async function joinQuickActions(person: Person, slug: string): Promise<boolean> {
  const group = await prisma.group.findFirst({
    where: { slug, kind: 'quick_actions' },
    select: { id: true },
  })
  if (!group) return false
  await prisma.membership.upsert({
    where: { userId_groupId: { userId: person.id, groupId: group.id } },
    create: { userId: person.id, groupId: group.id, status: 'member' },
    update: { status: 'member' },
  })
  return true
}
