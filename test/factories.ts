import { prisma } from '@/data/prisma'
import type { GroupKind, MembershipStatus, Prisma } from '@/generated/prisma/client'

let count = 0

/** A person with made-up, distinct values; pass what the test is about. */
export function createPerson(data: Partial<Prisma.UserCreateInput> = {}) {
  count += 1
  return prisma.user.create({
    data: { email: `person${count}@example.com`, name: `Person ${count}`, ...data },
  })
}

export function createGroup(
  data: Partial<Prisma.GroupUncheckedCreateInput> & { kind?: GroupKind } = {},
) {
  count += 1
  return prisma.group.create({
    data: { kind: 'stream', name: `Group ${count}`, slug: `group-${count}`, ...data },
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
