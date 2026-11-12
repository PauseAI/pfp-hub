import type { GroupKind, MembershipStatus, Prisma, Step } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'
import { canManage, FOR_EVERYONE, seesMemberContent, statusIn, visibleTo } from './rules'
import {
  dayOfDate,
  hasPassed,
  hubToday,
  nextEventOf,
  phaseOf,
  roundOf,
  type Dated,
  type Phase,
  type Round,
} from '@/lib/days'
import { hasLead } from '@/lib/manage'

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
  /** A stream's round (lib/days.ts). */
  firstDay: true,
  lastDay: true,
  applyBy: true,
  /** Only those who manage a hidden group see it at all (rule 14). */
  hidden: true,
  lead: { select: { id: true, name: true } },
} satisfies Prisma.GroupSelect

/** A group's days as days, and where it stands today: a stream's round (lib/days.ts). */
function withRound<Group extends Dated>(
  { firstDay, lastDay, applyBy, ...group }: Group,
  today: string,
): Omit<Group, keyof Dated> & Round & { phase: Phase } {
  const round = roundOf({ firstDay, lastDay, applyBy })
  return { ...group, ...round, phase: phaseOf(round, today) }
}

// Rule 3: what a group keeps for its members.
const memberFields = {
  instructions: true,
  resources: true,
  meetingLine: true,
  lumaUrl: true,
  discordChannelId: true,
} satisfies Prisma.GroupSelect

const sizeAndOwnStatus = (person: Person) =>
  ({
    _count: { select: { memberships: { where: { status: 'member' } } } },
    memberships: { where: { userId: person.id }, select: { status: true } },
  }) satisfies Prisma.GroupSelect

export type GroupSummary = Omit<
  Prisma.GroupGetPayload<{ select: typeof publicFields }>,
  keyof Dated
> &
  Round & {
    /** Where a stream stands today; anything else, and a stream without days, is open. */
    phase: Phase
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
const ownProgress = (person: Person) =>
  ({ where: { userId: person.id }, select: { doneAt: true } }) satisfies Prisma.Step$progressArgs

/**
 * A step as the pages show it: an event's day as a day, whether it has passed (an event that
 * has is no one's next step), and whether the person has marked it done.
 */
export type ShownStep<Row> = Omit<Row, 'day' | 'progress'> & {
  day: string | null
  past: boolean
  done: boolean
}

function shownStep<Row extends { isEvent: boolean; day: Date | null; progress: unknown[] }>(
  { progress, day, ...step }: Row,
  today: string,
): ShownStep<Row> {
  const shown = { ...step, day: dayOfDate(day) }
  return { ...shown, past: hasPassed(shown, today), done: progress.length > 0 }
}

export type GroupPage = GroupSummary & {
  /** Each with whether the person has marked it done. */
  steps: ShownStep<Step & { progress: unknown[] }>[]
  canManage: boolean
  /** Rule 17: an admin who is no member of this stream joins it at once. */
  canJoin: boolean
  /** The applications that wait (Spec 18); null unless the person manages the group. */
  waiting: number | null
  /** Null unless the person is a member or manages the group; a vacancy keeps nothing for them. */
  memberContent: Prisma.GroupGetPayload<{ select: typeof memberFields }> | null
}

/** Rule 4: how many applications wait in each of these groups. */
async function countWaiting(groupIds: string[]): Promise<Map<string, number>> {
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
    ...withRound(group, today),
    nextEvent: nextEventOf(
      steps.map((step) => ({ ...step, day: dayOfDate(step.day) })),
      today,
    ),
    memberCount: _count.memberships,
    membership: statusIn(group.kind, memberships),
  }))
}

/**
 * Rules 2 and 5: whether a group is one of the person's past activities: a stream that has
 * ended (lib/days.ts) which they were a member of or led; for an admin, every one that has.
 */
export function isPastActivity(person: Person, group: GroupSummary): boolean {
  if (group.phase !== 'past') return false
  return person.isAdmin || group.membership === 'member' || group.lead?.id === person.id
}

/** One group's page: the public content, and for members what the group keeps for them. */
export async function getGroup(person: Person, slug: string): Promise<GroupPage | null> {
  const group = await prisma.group.findFirst({
    where: { slug, ...visibleTo(person) },
    select: {
      ...publicFields,
      ...memberFields,
      ...sizeAndOwnStatus(person),
      leadId: true,
      steps: { orderBy: stepOrder, include: { progress: ownProgress(person) } },
    },
  })
  if (!group) return null
  const {
    instructions,
    resources,
    meetingLine,
    lumaUrl,
    discordChannelId,
    leadId,
    _count,
    memberships,
    steps,
    ...page
  } = group
  const membership = statusIn(page.kind, memberships)
  const manages = canManage(person, { leadId })
  const today = hubToday()
  const shown = steps.map((step) => shownStep(step, today))
  return {
    ...withRound(page, today),
    nextEvent: nextEventOf(shown, today),
    steps: shown,
    memberCount: _count.memberships,
    membership,
    canManage: manages,
    canJoin: person.isAdmin && hasLead(page.kind) && membership !== 'member',
    waiting: manages ? ((await countWaiting([page.id])).get(page.id) ?? 0) : null,
    memberContent:
      page.kind !== 'vacancy' && seesMemberContent(person, { leadId }, membership)
        ? { instructions, resources, meetingLine, lumaUrl, discordChannelId }
        : null,
  }
}

export type OwnGroup = GroupSummary & {
  /** Its steps in order, each with whether the person has marked it done. */
  steps: ShownStep<{ id: string; title: string; isEvent: boolean }>[]
  /** A local group's next meeting; null unless the person is a member or manages the group. */
  meetingLine: string | null
  /** The applications that wait; null unless the person manages the group. */
  waiting: number | null
}

/**
 * Rules 2, 3, 4 and 7: the groups the person is a member of, waits on an application to, or
 * leads, and Getting started, by name, with their own progress in each; also the streams that
 * have ended (`phase`), which the main page leaves out.
 */
export async function listOwnGroups(person: Person): Promise<OwnGroup[]> {
  const groups = await prisma.group.findMany({
    where: {
      OR: [
        { memberships: { some: { userId: person.id, status: { in: ['pending', 'member'] } } } },
        { leadId: person.id },
        { kind: FOR_EVERYONE },
      ],
      AND: [visibleTo(person)],
    },
    orderBy: { name: 'asc' },
    select: {
      ...publicFields,
      ...sizeAndOwnStatus(person),
      leadId: true,
      meetingLine: true,
      steps: {
        orderBy: stepOrder,
        select: { id: true, title: true, isEvent: true, day: true, progress: ownProgress(person) },
      },
    },
  })
  const waiting = await countWaiting(
    groups.filter((group) => canManage(person, group)).map(({ id }) => id),
  )
  const today = hubToday()
  return groups.map(({ _count, memberships, leadId, meetingLine, steps, ...group }) => {
    const membership = statusIn(group.kind, memberships)
    const shown = steps.map((step) => shownStep(step, today))
    return {
      ...withRound(group, today),
      nextEvent: nextEventOf(shown, today),
      memberCount: _count.memberships,
      membership,
      steps: shown,
      meetingLine: seesMemberContent(person, { leadId }, membership) ? meetingLine : null,
      waiting: canManage(person, { leadId }) ? (waiting.get(group.id) ?? 0) : null,
    }
  })
}
