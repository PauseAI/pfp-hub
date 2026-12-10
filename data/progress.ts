import type { GroupKind } from '@/generated/prisma/client'
import { dayOfDate, hasPassed } from '@/lib/days'
import { taskOrder } from './groups'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, statusIn } from './rules'

/**
 * Rule 8: a member marks a task for everyone of their project as done by them, or as not done
 * again; everyone a task of Get started (rule 7). A task that asks for a report is marked done
 * with `report`, which is saved with the mark (rule 37): without one it stays as it is. An event
 * whose day has passed is done no more, a workshop excepted (rule 37). Nothing changes once the
 * project has ended. Returns where the task is (its project, and its number among the project's
 * tasks), or null, changing nothing, if there is no such task for everyone, the person is not a
 * member of its project, which a template has none of (rule 30), or the report is missing.
 * Until 2026-12-10 a quest's step's (the vault's item "consider revamping projects so it's not
 * project level quest vs collab but task level").
 */
export async function setOwnDone(
  person: Person,
  taskId: string,
  done: boolean,
  report: string | null = null,
): Promise<{ kind: GroupKind; slug: string; number: number } | null> {
  if (!inHub(person)) return null
  const task = await prisma.task.findFirst({
    where: { id: taskId, everyone: true },
    select: {
      reportQuestion: true,
      isEvent: true,
      day: true,
      recordingUrl: true,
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
    if (hasPassed({ ...task, day: dayOfDate(task.day) })) return null
    const asked = task.reportQuestion !== ''
    if (asked && !report) return null
    // ON CONFLICT DO NOTHING: a second click on Mark done finds the task done already.
    await prisma.taskProgress.createMany({
      data: [{ userId: person.id, taskId, report: asked ? report : null }],
      skipDuplicates: true,
    })
  } else {
    await prisma.taskProgress.deleteMany({ where: { userId: person.id, taskId } })
  }
  const { kind, slug, tasks } = group
  return { kind, slug, number: tasks.findIndex(({ id }) => id === taskId) + 1 }
}
