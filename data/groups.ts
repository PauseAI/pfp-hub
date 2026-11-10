import type { GroupKind, MembershipStatus, Prisma, Step } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'
import { canManage, seesMemberContent } from './rules'

// Rule 1: what anyone signed in may read of a group.
const publicFields = {
  id: true,
  kind: true,
  name: true,
  slug: true,
  description: true,
  expectations: true,
  commitment: true,
  place: true,
  zip: true,
  lead: { select: { id: true, name: true } },
} satisfies Prisma.GroupSelect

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

export type GroupSummary = Prisma.GroupGetPayload<{ select: typeof publicFields }> & {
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

export type GroupPage = GroupSummary & {
  /** Each with whether the person has marked it done. */
  steps: (Step & { done: boolean })[]
  canManage: boolean
  /** Null unless the person is a member or manages the group. */
  memberContent: Prisma.GroupGetPayload<{ select: typeof memberFields }> | null
}

/** Every group, or those of one kind, by name: the public content. */
export async function listGroups(person: Person, kind?: GroupKind): Promise<GroupSummary[]> {
  const groups = await prisma.group.findMany({
    where: { kind },
    orderBy: { name: 'asc' },
    select: { ...publicFields, ...sizeAndOwnStatus(person) },
  })
  return groups.map(({ _count, memberships, ...group }) => ({
    ...group,
    memberCount: _count.memberships,
    membership: memberships[0]?.status ?? null,
  }))
}

/** One group's page: the public content, and for members what the group keeps for them. */
export async function getGroup(person: Person, slug: string): Promise<GroupPage | null> {
  const group = await prisma.group.findUnique({
    where: { slug },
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
  const membership = memberships[0]?.status ?? null
  return {
    ...page,
    steps: steps.map(({ progress, ...step }) => ({ ...step, done: progress.length > 0 })),
    memberCount: _count.memberships,
    membership,
    canManage: canManage(person, { leadId }),
    memberContent: seesMemberContent(person, { leadId }, membership)
      ? { instructions, resources, meetingLine, lumaUrl, discordChannelId }
      : null,
  }
}

export type OwnGroup = GroupSummary & {
  /** Its steps in order, each with whether the person has marked it done. */
  steps: { id: string; title: string; done: boolean }[]
  /** A local group's next meeting; null unless the person is a member or manages the group. */
  meetingLine: string | null
}

/**
 * Rules 2 and 3: the groups the person is a member of, waits on an application to, or leads,
 * by name, with their own progress in each.
 */
export async function listOwnGroups(person: Person): Promise<OwnGroup[]> {
  const groups = await prisma.group.findMany({
    where: {
      OR: [
        { memberships: { some: { userId: person.id, status: { in: ['pending', 'member'] } } } },
        { leadId: person.id },
      ],
    },
    orderBy: { name: 'asc' },
    select: {
      ...publicFields,
      ...sizeAndOwnStatus(person),
      leadId: true,
      meetingLine: true,
      steps: {
        orderBy: stepOrder,
        select: { id: true, title: true, progress: ownProgress(person) },
      },
    },
  })
  return groups.map(({ _count, memberships, leadId, meetingLine, steps, ...group }) => {
    const membership = memberships[0]?.status ?? null
    return {
      ...group,
      memberCount: _count.memberships,
      membership,
      steps: steps.map(({ progress, ...step }) => ({ ...step, done: progress.length > 0 })),
      meetingLine: seesMemberContent(person, { leadId }, membership) ? meetingLine : null,
    }
  })
}
