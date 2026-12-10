import type { GroupKind } from '@/generated/prisma/client'
import { taskOrder } from './groups'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, statusIn } from './rules'

/**
 * Rule 8: a member marks a task for everyone of their project as done by them, or as not done
 * again; everyone a task of Get started (rule 7). Nothing changes once the project has ended.
 * Returns where the task is (its project, and its number among the project's tasks), or null,
 * changing nothing, if there is no such task for everyone, or the person is not a member of
 * its project, which a template has none of (rule 30). Until 2026-12-10 a quest's step's (the
 * vault's item "consider revamping projects so it's not project level quest vs collab but task
 * level").
 */
export async function setOwnDone(
  person: Person,
  taskId: string,
  done: boolean,
): Promise<{ kind: GroupKind; slug: string; number: number } | null> {
  if (!inHub(person)) return null
  const task = await prisma.task.findFirst({
    where: { id: taskId, everyone: true },
    select: {
      group: {
        select: {
          kind: true,
          enrolls: true,
          slug: true,
          template: true,
          ended: true,
          tasks: { orderBy: taskOrder, select: { id: true } },
          memberships: { where: { userId: person.id, status: 'member' }, select: { status: true } },
        },
      },
    },
  })
  if (!task || task.group.template || task.group.ended) return null
  const { group } = task
  if (statusIn(group, group.memberships) !== 'member') return null
  if (done) {
    // ON CONFLICT DO NOTHING: a second click on Mark done finds the task done already.
    await prisma.taskProgress.createMany({
      data: [{ userId: person.id, taskId }],
      skipDuplicates: true,
    })
  } else {
    await prisma.taskProgress.deleteMany({ where: { userId: person.id, taskId } })
  }
  const { kind, slug, tasks } = group
  return { kind, slug, number: tasks.findIndex(({ id }) => id === taskId) + 1 }
}
