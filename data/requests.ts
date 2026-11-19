import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { PROJECTS } from '@/lib/kinds'
import { KEPT_DAYS } from './hub'
import { makeLocalGroup } from './manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { IN_HUB, inHub, isAdmin } from './rules'

// What waits for the core team of a project or a team (the project ",create hub v2", Spec
// 14.3, 15, 19; rules 47 and 48 of data/rules.ts): a creator's request to list their project
// for everyone, and a local community's application to become a local group. Each is a row of
// `requests` (kinds `listing` and `local_group`), sent from the project's or the community's
// page (data/projects.ts, data/teams.ts) and decided here, by an admin, in the admins' one
// list. An application to the hub and a request to become a member are a person's own:
// data/hub.ts.

const DAY_MS = 86_400_000

/** A project's or a team's requests. */
const OF_GROUPS = ['listing', 'local_group'] as const
type GroupRequestKind = (typeof OF_GROUPS)[number]

/** Rule 48: a community's lead as its request names them stands while they are in it, and in the hub. */
const stands = (leadId: string) =>
  ({
    some: { userId: leadId, status: 'member', user: IN_HUB },
  }) satisfies Prisma.MembershipListRelationFilter

/**
 * Rule 5: how many applications and requests wait in the whole hub, of every kind: the number
 * on the admins' "Applications". Null for anybody else.
 */
export async function countAllWaiting(person: Person): Promise<number | null> {
  if (!isAdmin(person)) return null
  const [applications, requests] = await Promise.all([
    prisma.membership.count({ where: { status: 'pending' } }),
    prisma.request.count({ where: { status: 'pending' } }),
  ])
  return applications + requests
}

/**
 * Rules 47 and 48: the requests to list a project and to become a local group, for admins:
 * those that wait, oldest first, each with what it is about, who sent it, and for a community
 * the lead it names, what it has done, and whether that lead still stands (`leadStands`: in
 * the community and in the hub); and those decided in the last `KEPT_DAYS` days, newest
 * first, which can be undone. Null for anybody else.
 */
export async function listGroupRequests(person: Person, now = new Date()) {
  if (!isAdmin(person)) return null
  const rows = await prisma.request.findMany({
    where: {
      kind: { in: [...OF_GROUPS] },
      OR: [
        { status: 'pending' },
        { decidedAt: { gt: new Date(now.getTime() - KEPT_DAYS * DAY_MS) } },
      ],
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      kind: true,
      status: true,
      text: true,
      createdAt: true,
      decidedAt: true,
      decidedBy: { select: { id: true, name: true } },
      sender: { select: { id: true, name: true } },
      lead: {
        select: {
          id: true,
          name: true,
          standing: true,
          memberships: { where: { status: 'member' }, select: { groupId: true } },
        },
      },
      group: {
        select: {
          id: true,
          kind: true,
          name: true,
          slug: true,
          description: true,
          place: true,
          _count: { select: { memberships: { where: { status: 'member' } } } },
        },
      },
    },
  })
  // A group's request goes with the group: `group` is always there.
  const requests = rows.flatMap(({ group, kind, lead, ...request }) => {
    if (!group) return []
    const { _count, ...rest } = group
    const inside = lead?.memberships.some(({ groupId }) => groupId === group.id) ?? false
    return [
      {
        ...request,
        kind: kind as GroupRequestKind,
        group: { ...rest, size: _count.memberships },
        lead: lead && { id: lead.id, name: lead.name },
        leadStands: lead !== null && inside && inHub(lead),
      },
    ]
  })
  return {
    waiting: requests.filter((request) => request.status === 'pending'),
    decided: requests
      .filter((request) => request.status !== 'pending')
      .sort((a, b) => (b.decidedAt?.getTime() ?? 0) - (a.decidedAt?.getTime() ?? 0)),
  }
}

export type GroupDecision = {
  kind: GroupRequestKind
  status: 'accepted' | 'rejected'
  group: { id: string; kind: GroupKind; name: string; slug: string }
  /** Who sent it and hears what was decided; null if they are gone. */
  sender: { id: string; email: string } | null
  /** `local_group`, accepted: who leads it now, and hears of it too. */
  lead: { id: string; name: string; email: string } | null
}

/**
 * Rules 47 and 48: an admin accepts or declines a request that waits. A request to list a
 * project, accepted, lists it for everyone (the action then has the bot make its Discord role
 * and channel: Spec 17); a community's application, accepted, makes it a local group with the
 * lead it names (`makeLocalGroup`), who has to be in the community and in the hub still.
 * Declined, nothing changes, and it may be sent again. Returns what its email needs; null,
 * changing nothing, for anybody else, for a request that waits no more, and for a community
 * whose lead does not stand.
 */
export async function decideGroupRequest(
  person: Person,
  requestId: string,
  status: 'accepted' | 'rejected',
): Promise<GroupDecision | null> {
  if (!isAdmin(person)) return null
  return prisma.$transaction(async (tx) => {
    const waiting = {
      id: requestId,
      kind: { in: [...OF_GROUPS] },
      status: 'pending',
    } satisfies Prisma.RequestWhereInput
    const request = await tx.request.findFirst({
      where: waiting,
      select: {
        kind: true,
        groupId: true,
        leadId: true,
        sender: { select: { id: true, email: true } },
        lead: { select: { id: true, name: true, email: true } },
        group: { select: { id: true, kind: true, name: true, slug: true } },
      },
    })
    if (!request?.group) return null
    const { group, leadId } = request
    const kind = request.kind as GroupRequestKind
    if (status === 'accepted' && kind === 'local_group') {
      const led = leadId
        ? await tx.group.count({
            where: { id: group.id, kind: 'local_community', memberships: stands(leadId) },
          })
        : 0
      if (led === 0) return null
    }
    // Only the row that still waits: of two who decide at once, the first one's stands.
    const { count } = await tx.request.updateMany({
      where: waiting,
      data: { status, decidedAt: new Date(), decidedById: person.id },
    })
    if (count === 0) return null
    if (status === 'accepted' && kind === 'listing') {
      await tx.group.updateMany({
        where: { id: group.id, kind: { in: [...PROJECTS] }, teamId: null, enrolls: null },
        data: { listed: true },
      })
    }
    if (status === 'accepted' && kind === 'local_group' && leadId) {
      for (const statement of makeLocalGroup(group.id, leadId, person.id, tx)) await statement
    }
    const made = status === 'accepted' && kind === 'local_group'
    return {
      kind,
      status,
      group: made ? { ...group, kind: 'local_group' } : group,
      sender: request.sender,
      lead: made ? request.lead : null,
    }
  })
}

/**
 * Rules 47 and 48: an admin undoes a decision of the last `KEPT_DAYS` days: the request waits
 * again, and nobody is emailed. A project that was listed by it is unlisted, and has no place
 * among the recommended ones. A local group that was made by it is a local community again:
 * it has no lead, anybody joins it with one click, its trial team members are team members,
 * and the applications that wait in it go. Returns the group, for its Discord roles; null,
 * changing nothing, for anybody else, for a request that waits, and for a group that is no
 * longer what the decision made it.
 */
export async function undoGroupRequest(
  person: Person,
  requestId: string,
  now = new Date(),
): Promise<{ groupId: string } | null> {
  if (!isAdmin(person)) return null
  return prisma.$transaction(async (tx) => {
    const decided = {
      id: requestId,
      kind: { in: [...OF_GROUPS] },
      status: { not: 'pending' },
      decidedAt: { gt: new Date(now.getTime() - KEPT_DAYS * DAY_MS) },
    } satisfies Prisma.RequestWhereInput
    const request = await tx.request.findFirst({
      where: decided,
      select: { kind: true, status: true, groupId: true },
    })
    if (!request?.groupId) return null
    const { kind, status, groupId } = request
    if (status === 'accepted' && kind === 'listing') {
      const { count } = await tx.group.updateMany({
        where: { id: groupId, listed: true },
        data: { listed: false, recommended: null },
      })
      if (count === 0) return null
    }
    if (status === 'accepted' && kind === 'local_group') {
      const { count } = await tx.group.updateMany({
        where: { id: groupId, kind: 'local_group' },
        data: { kind: 'local_community', byApplication: false, leadId: null },
      })
      if (count === 0) return null
      await tx.membership.deleteMany({ where: { groupId, status: { not: 'member' } } })
      await tx.membership.updateMany({ where: { groupId, trial: true }, data: { trial: false } })
    }
    await tx.request.updateMany({
      where: decided,
      data: { status: 'pending', decidedAt: null, decidedById: null },
    })
    return { groupId }
  })
}
