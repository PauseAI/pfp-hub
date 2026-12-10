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
 * A group: what a stream was before v2, unless told otherwise: a project that is joined by
 * application and listed for everyone.
 */
export function createGroup(
  data: Partial<Prisma.GroupUncheckedCreateInput> & { kind?: GroupKind } = {},
) {
  count += 1
  return prisma.group.create({
    data: {
      kind: 'project',
      byApplication: true,
      listed: true,
      name: `Group ${count}`,
      slug: `group-${count}`,
      ...data,
    },
  })
}

/**
 * A moment `seconds` before now. The hub stamps a row to the millisecond, and rows a test writes
 * one after the other often share one (the test database does not wait for its disk), so that a
 * list ordered by that stamp returns them in either order: a test that expects them in the order
 * they were written stamps them a second apart with this.
 */
export const secondsAgo = (seconds: number) => new Date(Date.now() - seconds * 1000)

/** A membership, stamped `createdAt` where the test gives one (`secondsAgo`). */
export function createMembership(
  userId: string,
  groupId: string,
  status: MembershipStatus,
  applicationText: string | null = null,
  createdAt?: Date,
) {
  return prisma.membership.create({
    data: { userId, groupId, status, applicationText, createdAt },
  })
}

/** A task's people, as a task is created with them: `{ people: given(…) }`. */
export const given = (...userIds: string[]) => ({
  create: userIds.map((userId, place) => ({
    userId,
    createdAt: secondsAgo(userIds.length - place),
  })),
})

/** The ids of a task's people, in the order they got it (rule 36). */
export async function peopleOf(taskId: string): Promise<string[]> {
  const rows = await prisma.taskPerson.findMany({
    where: { taskId },
    orderBy: [{ createdAt: 'asc' }, { userId: 'asc' }],
    select: { userId: true },
  })
  return rows.map(({ userId }) => userId)
}
