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

export type GroupPage = GroupSummary & {
  steps: Step[]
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
      steps: { orderBy: { position: 'asc' } },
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
    ...page
  } = group
  const membership = memberships[0]?.status ?? null
  return {
    ...page,
    memberCount: _count.memberships,
    membership,
    canManage: canManage(person, { leadId }),
    memberContent: seesMemberContent(person, { leadId }, membership)
      ? { instructions, resources, meetingLine, lumaUrl, discordChannelId }
      : null,
  }
}
