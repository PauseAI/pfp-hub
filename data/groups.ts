import type { GroupKind, MembershipStatus, Prisma, Step } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'
import {
  canManage,
  FOR_EVERYONE,
  IN_COMMUNITY,
  inHub,
  MANAGED,
  seesMemberContent,
  statusIn,
  visibleTo,
} from './rules'
import { dayOfDate, hasPassed, hubToday, nextEventOf } from '@/lib/days'
import { hasLead } from '@/lib/kinds'

// Rule 1: what anyone signed in may read of a group.
const publicFields = {
  id: true,
  kind: true,
  name: true,
  slug: true,
  description: true,
  expectations: true,
  /** What its apply page asks (lib/applications.ts). */
  questions: true,
  commitment: true,
  place: true,
  zip: true,
  /** How one gets in (lib/kinds.ts): by application or with one click, or nobody joins it. */
  byApplication: true,
  enrolls: true,
  /** A project: among the national projects; its team's; how it ended, if it has. */
  listed: true,
  teamId: true,
  ended: true,
  /** Only those who manage a hidden group see it at all (rule 14). */
  hidden: true,
  lead: { select: { id: true, name: true } },
} satisfies Prisma.GroupSelect

// Rule 3: what a group keeps for its members.
const memberFields = {
  instructions: true,
  resources: true,
  discordChannelId: true,
} satisfies Prisma.GroupSelect

const sizeAndOwnStatus = (person: Person) =>
  ({
    _count: { select: { memberships: { where: { status: 'member' } } } },
    memberships: { where: { userId: person.id }, select: { status: true } },
  }) satisfies Prisma.GroupSelect

export type GroupSummary = Prisma.GroupGetPayload<{ select: typeof publicFields }> & {
  /** The day of its next event (lib/days.ts, `nextEventOf`); null for none. */
  nextEvent: string | null
  memberCount: number
  /** The person's own status in it. */
  membership: MembershipStatus | null
}

/** A group's steps in the order of its page; a step's number is its place in it, from 1. */
export const stepOrder = [
  { position: 'asc' },
  { id: 'asc' },
] satisfies Prisma.StepOrderByWithRelationInput[]

// Rule 2: whether the person has marked a step done.
export const ownProgress = (person: Person) =>
  ({ where: { userId: person.id }, select: { doneAt: true } }) satisfies Prisma.Step$progressArgs

/**
 * A step as the pages show it: an event's day as a day, whether it has passed (an event that
 * has is no one's next step; a workshop never has), and whether it is done for the person:
 * they have marked it, or its action is "Connect Discord" and they have connected (rule 37).
 */
export type ShownStep<Row> = Omit<Row, 'day' | 'progress'> & {
  day: string | null
  past: boolean
  done: boolean
}

type StepRow = {
  isEvent: boolean
  day: Date | null
  recordingUrl: string | null
  connectsDiscord: boolean
  progress: unknown[]
}

export function shownStep<Row extends StepRow>(
  { progress, day, ...step }: Row,
  person: Person,
  today: string,
): ShownStep<Row> {
  const shown = { ...step, day: dayOfDate(day) }
  const connected = step.connectsDiscord && person.discordUserId !== null
  return { ...shown, past: hasPassed(shown, today), done: progress.length > 0 || connected }
}

/** What `shownStep` asks of a step, besides the person's own progress. */
export const stepState = {
  isEvent: true,
  day: true,
  recordingUrl: true,
  connectsDiscord: true,
} satisfies Prisma.StepSelect

/**
 * Rule 30: whether the person is in a local community: the quest that comes with one is
 * theirs then, as Get started is everyone's.
 */
export async function inCommunity(person: Person): Promise<boolean> {
  if (!inHub(person)) return false
  return (await prisma.membership.count({ where: { userId: person.id, ...IN_COMMUNITY } })) > 0
}

export type GroupPage = GroupSummary & {
  /** Each with whether the person has marked it done. */
  steps: ShownStep<Step & { progress: unknown[] }>[]
  canManage: boolean
  /** Rule 17: an admin who is no member of what is joined by application joins it at once. */
  canJoin: boolean
  /** The applications that wait (Spec 18); null unless the person manages the group. */
  waiting: number | null
  /** Null unless the person is a member or manages the group; a vacancy keeps nothing for them. */
  memberContent: Prisma.GroupGetPayload<{ select: typeof memberFields }> | null
}

/** Rule 4: how many applications wait in each of these groups. */
export async function countWaiting(groupIds: string[]): Promise<Map<string, number>> {
  if (groupIds.length === 0) return new Map()
  const counts = await prisma.membership.groupBy({
    by: ['groupId'],
    where: { groupId: { in: groupIds }, status: 'pending' },
    _count: true,
  })
  return new Map(counts.map(({ groupId, _count }) => [groupId, _count]))
}

/** Every group the person may see, or those of one kind, by name: the public content. */
export async function listGroups(person: Person, kind?: GroupKind): Promise<GroupSummary[]> {
  const groups = await prisma.group.findMany({
    where: { kind, ...visibleTo(person) },
    orderBy: { name: 'asc' },
    select: {
      ...publicFields,
      ...sizeAndOwnStatus(person),
      steps: { where: { isEvent: true }, select: { isEvent: true, day: true } },
    },
  })
  const today = hubToday()
  return groups.map(({ _count, memberships, steps, ...group }) => ({
    ...group,
    nextEvent: nextEventOf(
      steps.map((step) => ({ ...step, day: dayOfDate(step.day) })),
      today,
    ),
    memberCount: _count.memberships,
    membership: statusIn(group, memberships),
  }))
}

/** One group's page: the public content, and for members what the group keeps for them. */
export async function getGroup(person: Person, slug: string): Promise<GroupPage | null> {
  const group = await prisma.group.findFirst({
    where: { slug, ...visibleTo(person) },
    select: {
      ...publicFields,
      ...memberFields,
      ...sizeAndOwnStatus(person),
      ...MANAGED,
      steps: { orderBy: stepOrder, include: { progress: ownProgress(person) } },
    },
  })
  if (!group) return null
  const { instructions, resources, discordChannelId, _count, memberships, steps, ...rest } = group
  const { leadId, creatorId, team, ...page } = rest
  const managed = { kind: page.kind, leadId, creatorId, team }
  const membership = statusIn(page, memberships)
  const manages = canManage(person, managed)
  const today = hubToday()
  const shown = steps.map((step) => shownStep(step, person, today))
  return {
    ...page,
    nextEvent: nextEventOf(shown, today),
    steps: shown,
    memberCount: _count.memberships,
    membership,
    canManage: manages,
    canJoin: person.isAdmin && hasLead(page) && membership !== 'member',
    waiting: manages ? ((await countWaiting([page.id])).get(page.id) ?? 0) : null,
    memberContent:
      page.kind !== 'vacancy' && seesMemberContent(person, managed, membership)
        ? { instructions, resources, discordChannelId }
        : null,
  }
}

export type OwnGroup = GroupSummary & {
  /** Its steps in order, each with whether the person has marked it done. */
  steps: ShownStep<{ id: string; title: string; isEvent: boolean }>[]
  /** The applications that wait; null unless the person manages the group. */
  waiting: number | null
}

/**
 * Rules 2, 3, 4 and 7: the groups the person is a member of, waits on an application to, or
 * leads, and Get started, by name, with their own progress in each; also the projects that
 * have ended (`ended`). The pages of teams are built on it; Projects has its own list
 * (data/projects.ts).
 */
export async function listOwnGroups(person: Person): Promise<OwnGroup[]> {
  const groups = await prisma.group.findMany({
    where: {
      OR: [
        { memberships: { some: { userId: person.id, status: { in: ['pending', 'member'] } } } },
        { leadId: person.id },
        FOR_EVERYONE,
      ],
      AND: [visibleTo(person)],
    },
    orderBy: { name: 'asc' },
    select: {
      ...publicFields,
      ...sizeAndOwnStatus(person),
      ...MANAGED,
      steps: {
        orderBy: stepOrder,
        select: { id: true, title: true, ...stepState, progress: ownProgress(person) },
      },
    },
  })
  const waiting = await countWaiting(
    groups.filter((group) => canManage(person, group)).map(({ id }) => id),
  )
  const today = hubToday()
  return groups.map(({ _count, memberships, leadId, creatorId, team, steps, ...group }) => {
    const membership = statusIn(group, memberships)
    const shown = steps.map((step) => shownStep(step, person, today))
    const manages = canManage(person, { kind: group.kind, leadId, creatorId, team })
    return {
      ...group,
      nextEvent: nextEventOf(shown, today),
      memberCount: _count.memberships,
      membership,
      steps: shown,
      waiting: manages ? (waiting.get(group.id) ?? 0) : null,
    }
  })
}
