import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { phaseOf, roundOf } from '@/lib/days'
import { listAdminEmails, type Person } from './people'
import { prisma } from './prisma'
import {
  canManage,
  FOR_EVERYONE,
  LEAVABLE,
  managedBy,
  seesMemberContent,
  SHARED,
  visibleTo,
} from './rules'

// Where a membership begins and ends (Spec 14, 18; for slice 3's Discord roles, Spec 23):
// it begins in `decide` (Accept), in `admitAdmin` (an admin's "Join stream" or "Join group") and, for a lead,
// in `addGroup` and `updateSettings` of data/manage.ts; it ends in `undoDecision` (Undo of an
// acceptance: rejecting someone accepted is Undo, then Reject), in `removeMember` (Remove,
// beside a member in Manage), in `leave` (Leave, at the foot of the group's page) and with the group in `removeGroup`. After each the actions bring the person's Discord roles up to date
// (lib/discord.ts). It also ends with the person (data/deletion.ts), whose roles are taken away before. A stream without application, which has no Discord, begins in
// `joinOpenStream`; Getting started has no memberships, everyone is in it (rule 7); an
// accepted vacancy makes nobody a member of anything (Spec 16) and has no channel.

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

/**
 * What somebody answered on an apply page, under the question as it stood then (Spec 14): the
 * group's questions may change, and what was asked stays with what was answered.
 */
export type Answer = { question: string; answer: string }

// What `application_answers` holds, as answers: anything else in it counts for nothing.
function answersOf(stored: unknown): Answer[] {
  const all = Array.isArray(stored) ? (stored as Partial<Answer | null>[]) : []
  return all.filter(
    (one): one is Answer => typeof one?.question === 'string' && typeof one.answer === 'string',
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
      applicationAnswers: true,
      createdAt: true,
      decidedAt: true,
      group: { select: { id: true, kind: true, name: true, slug: true } },
    },
  })
}

/**
 * Rule 3: who is a member of a group, by name; null unless the person is one or manages it.
 * A stream without application, which everyone joins alone, and a vacancy, whose accepted
 * applicants are no members (Spec 16), show theirs to those who manage them only. Getting
 * started, which everyone is in, has no list (rule 7).
 */
export async function listMembers(person: Person, groupId: string) {
  const group = await standing(person, groupId)
  if (!group || group.kind === FOR_EVERYONE) return null
  if (!seesMemberContent(person, group, group.membership)) return null
  if (!SHARED.includes(group.kind) && !canManage(person, group)) return null
  const members = await prisma.membership.findMany({
    where: { groupId, status: 'member' },
    orderBy: { user: { name: 'asc' } },
    select: { user: { select: { id: true, name: true, discordUserId: true } } },
  })
  // Who has connected Discord: for those who manage the group (Spec 18).
  const manages = canManage(person, group)
  return members.map(({ user: { discordUserId, ...user } }) => ({
    ...user,
    discord: manages && discordUserId !== null,
  }))
}

/**
 * Rule 4: every membership of a group, oldest first: pending applications, members, the
 * rejected, each with what a lead reviews (Spec 17, 18). Null unless the person manages it.
 */
export async function listApplications(person: Person, groupId: string) {
  const group = await standing(person, groupId)
  if (!group || !canManage(person, group)) return null
  const applications = await prisma.membership.findMany({
    where: { groupId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      status: true,
      applicationText: true,
      applicationAnswers: true,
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
          whyAiRisk: true,
          wantedWork: true,
          discordName: true,
        },
      },
    },
  })
  return applications.map(({ applicationAnswers, ...application }) => ({
    ...application,
    answers: answersOf(applicationAnswers),
  }))
}

/**
 * Rule 5: every application that waits, in the whole hub, oldest first, each with the group
 * whose Manage decides it: the admins' one list of them (Spec 18). Null for anybody else.
 */
export async function listWaiting(person: Person) {
  if (!person.isAdmin) return null
  return prisma.membership.findMany({
    where: { status: 'pending' },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      createdAt: true,
      user: { select: { id: true, name: true, state: true } },
      group: { select: { id: true, kind: true, name: true, slug: true } },
    },
  })
}

/** What a stream's days decide (lib/days.ts): whether it takes applications, or joins, today. */
const round = { firstDay: true, lastDay: true, applyBy: true } as const

/**
 * Rule 7: joins a stream without application, at once, while it is open. Anything else is
 * joined by an application that its lead accepts, or not at all (Getting started): for anything
 * else this returns false and changes nothing, as it does for a hidden one (rule 14) and for
 * one past its join-by day.
 */
export async function joinOpenStream(person: Person, slug: string): Promise<boolean> {
  const group = await prisma.group.findFirst({
    where: { slug, kind: 'open_stream', ...visibleTo(person) },
    select: { id: true, ...round },
  })
  if (!group || phaseOf(roundOf(group)) !== 'open') return false
  await prisma.membership.upsert({
    where: { userId_groupId: { userId: person.id, groupId: group.id } },
    create: { userId: person.id, groupId: group.id, status: 'member' },
    update: { status: 'member' },
  })
  return true
}

/**
 * A membership that begins without an application: a lead's when they are named, an admin's
 * who joins a stream or a local group. Whatever the person was in the group before, they are a member now; one
 * who is a member already stays as they were. For a transaction of the caller's.
 */
export function admit(userId: string, groupId: string, deciderId: string) {
  const admitted = { status: 'member', decidedAt: new Date(), decidedById: deciderId } as const
  return [
    prisma.membership.updateMany({
      where: { userId, groupId, status: { not: 'member' } },
      data: admitted,
    }),
    prisma.membership.createMany({
      data: [{ userId, groupId, ...admitted }],
      skipDuplicates: true,
    }),
  ]
}

/**
 * Rule 17: an admin joins a stream or a local group at once, without an application, whatever
 * they were in it before. Returns the group; null, changing nothing, for anybody else and for
 * what is neither. Their Discord role begins (the caller's `syncRolesLogged`).
 */
export async function admitAdmin(
  person: Person,
  slug: string,
): Promise<{ kind: GroupKind; slug: string } | null> {
  if (!person.isAdmin) return null
  const group = await prisma.group.findFirst({
    where: { slug, kind: { in: ['stream', 'local_group'] } },
    select: { id: true, kind: true, slug: true },
  })
  if (!group) return null
  await prisma.$transaction(admit(person.id, group.id, person.id))
  return { kind: group.kind, slug: group.slug }
}

/** Who reviews applications to a group, and the group as its emails name it. */
const reviewed = {
  id: true,
  kind: true,
  name: true,
  slug: true,
  lead: { select: { email: true } },
} as const

export type Application = {
  group: { id: string; kind: GroupKind; name: string; slug: string }
  /** Whom to tell that it came in: the group's lead, or the admins where it has none. */
  reviewers: string[]
}

/**
 * Rule 12: the person applies to a stream, a local group or a vacancy (Spec 14, 16), with the
 * one text or with their answers to its questions (the caller has read them:
 * lib/applications.ts). One who was rejected applies again, in the same row. Null, changing
 * nothing, for a stream without application, Getting started, a group the person leads, is in
 * or waits on, a hidden one, a stream after its apply-by day, or one that does not exist.
 */
export async function applyTo(
  person: Person,
  groupId: string,
  text: string | null,
  answers: Answer[] = [],
): Promise<Application | null> {
  const group = await prisma.group.findFirst({
    where: {
      id: groupId,
      kind: { in: ['stream', 'local_group', 'vacancy'] },
      // Not hidden (rule 14), whoever the person is; and not their own group.
      hidden: false,
      OR: [{ leadId: null }, { leadId: { not: person.id } }],
    },
    select: { ...reviewed, ...round },
  })
  if (!group || phaseOf(roundOf(group)) !== 'open') return null
  const application = {
    status: 'pending',
    applicationText: text,
    applicationAnswers: answers,
  } as const
  // ON CONFLICT DO NOTHING: whoever has a row already applies again only if it was rejected.
  const { count } = await prisma.membership.createMany({
    data: [{ userId: person.id, groupId, ...application }],
    skipDuplicates: true,
  })
  if (count === 0) {
    const again = await prisma.membership.updateMany({
      where: { userId: person.id, groupId, status: 'rejected' },
      data: { ...application, decidedAt: null, decidedById: null, createdAt: new Date() },
    })
    if (again.count === 0) return null
  }
  const { lead, firstDay: _first, lastDay: _last, applyBy: _applyBy, ...named } = group
  const reviewers = lead ? [lead.email] : await listAdminEmails()
  return { group: named, reviewers }
}

export type Decision = {
  status: 'member' | 'rejected'
  group: { kind: GroupKind; name: string; slug: string }
  applicant: { id: string; email: string }
  /** Who decided: a vacancy's reply goes out in their name. */
  decider: { email: string; name: string }
}

/**
 * Rule 13: the lead of the group or an admin accepts (`member`) or rejects an application that
 * waits. Returns what its email needs; null, changing nothing, for anybody else and for one
 * that waits no more.
 */
export async function decide(
  person: Person,
  membershipId: string,
  status: 'member' | 'rejected',
): Promise<Decision | null> {
  const where = { id: membershipId, status: 'pending', group: managedBy(person) } as const
  const application = await prisma.membership.findFirst({
    where,
    select: {
      group: { select: { kind: true, name: true, slug: true } },
      user: { select: { id: true, email: true } },
    },
  })
  if (!application) return null
  // Only the row that still waits: of two who decide at once, the first one's stands.
  const { count } = await prisma.membership.updateMany({
    where,
    data: { status, decidedAt: new Date(), decidedById: person.id },
  })
  if (count === 0) return null
  // Accepted into a stream or a local group, the person is a member from here on, and their
  // Discord role begins (the caller's `syncRolesLogged`).
  return {
    status,
    group: application.group,
    applicant: application.user,
    decider: { email: person.email, name: person.name },
  }
}

/**
 * Rule 13: undoes the decision on an application: it waits again, and an accepted person is
 * a member no more, and their Discord role ends (the caller's `syncRolesLogged`). Nothing is
 * emailed. Returns the group and whose application it is; null, changing nothing, for anybody but its lead and admins, for an application that
 * waits, and for the lead's own membership.
 */
export async function undoDecision(
  person: Person,
  membershipId: string,
): Promise<{ kind: GroupKind; slug: string; userId: string } | null> {
  const membership = await prisma.membership.findFirst({
    where: { id: membershipId, status: { in: ['member', 'rejected'] }, group: managedBy(person) },
    select: { userId: true, group: { select: { kind: true, slug: true, leadId: true } } },
  })
  if (!membership || membership.userId === membership.group.leadId) return null
  await prisma.membership.updateMany({
    where: { id: membershipId, status: { in: ['member', 'rejected'] }, group: managedBy(person) },
    data: { status: 'pending', decidedAt: null, decidedById: null },
  })
  const { kind, slug } = membership.group
  return { kind, slug, userId: membership.userId }
}

/**
 * Rule 19: the lead of a group and admins remove a member of a stream, with or without
 * application, or of a local group. The membership is gone, as if there had been none: they
 * may apply (or join) again, and their Discord role ends (the caller's `syncRolesLogged`).
 * Nobody is emailed. Returns true; false, changing nothing, for anybody but its lead and
 * admins, for one who is no member, and for the lead's own membership.
 */
export async function removeMember(
  person: Person,
  groupId: string,
  userId: string,
): Promise<boolean> {
  const { count } = await prisma.membership.deleteMany({
    where: {
      userId,
      groupId,
      status: 'member',
      group: { AND: [managedBy(person), leftBy(userId)] },
    },
  })
  return count > 0
}

/** Rules 19 and 21: the groups whose members leave, or are removed, but for their lead. */
function leftBy(userId: string): Prisma.GroupWhereInput {
  return {
    kind: { in: [...LEAVABLE] },
    OR: [{ leadId: null }, { leadId: { not: userId } }],
  }
}

/**
 * Rule 21: the person withdraws their application that waits (`pending`), to a stream, a
 * local group or a vacancy, or leaves a stream, with or without application, or a local group
 * they are a member of (`member`), unless they lead it. Their membership is gone, as if there
 * had been none, with what they wrote: they may apply, or join, again, and a member's Discord
 * role ends (the caller's `syncRolesLogged`). Nobody is emailed. Returns the group; null,
 * changing nothing, for anything else: also for an application decided in the meantime, and
 * for a lead named in the meantime.
 */
export async function leave(
  person: Person,
  slug: string,
  status: 'pending' | 'member',
): Promise<{ kind: GroupKind; slug: string } | null> {
  const group = await prisma.group.findUnique({
    where: { slug },
    select: { id: true, kind: true, slug: true },
  })
  if (!group) return null
  const { count } = await prisma.membership.deleteMany({
    where: {
      userId: person.id,
      groupId: group.id,
      status,
      ...(status === 'member' && { group: leftBy(person.id) }),
    },
  })
  return count > 0 ? { kind: group.kind, slug: group.slug } : null
}
