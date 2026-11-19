import { prisma } from '@/data/prisma'
import type { GroupKind, MembershipStatus, Prisma } from '@/generated/prisma/client'

let count = 0

/**
 * A person with made-up, distinct values, who is in the hub, a member, unless told otherwise:
 * every rule but those of the way in is about such a one. Pass what the test is about.
 */
export function createPerson(data: Partial<Prisma.UserCreateInput> = {}) {
  count += 1
  return prisma.user.create({
    data: {
      email: `person${count}@example.com`,
      name: `Person ${count}`,
      standing: 'member',
      ...data,
    },
  })
}

/**
 * A group: what a stream was before v2, unless told otherwise: a quest that is joined by
 * application and listed for everyone.
 */
export function createGroup(
  data: Partial<Prisma.GroupUncheckedCreateInput> & { kind?: GroupKind } = {},
) {
  count += 1
  return prisma.group.create({
    data: {
      kind: 'quest',
      byApplication: true,
      listed: true,
      name: `Group ${count}`,
      slug: `group-${count}`,
      ...data,
    },
  })
}

export function createMembership(
  userId: string,
  groupId: string,
  status: MembershipStatus,
  applicationText: string | null = null,
) {
  return prisma.membership.create({ data: { userId, groupId, status, applicationText } })
}
