import type { GroupKind } from '@/generated/prisma/client'
import { stepOrder } from './groups'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, statusIn } from './rules'

/**
 * Rule 8: a member marks a step of their quest as done by them, or as not done again, and
 * everyone a step of Get started (rule 7). Returns where the step is (its group, and its
 * number among the group's steps), or null, changing nothing, if there is no such step or the
 * person is not a member of its group.
 */
export async function setStepDone(
  person: Person,
  stepId: string,
  done: boolean,
): Promise<{ kind: GroupKind; slug: string; number: number } | null> {
  const step = await prisma.step.findUnique({
    where: { id: stepId },
    select: {
      group: {
        select: {
          kind: true,
          enrolls: true,
          slug: true,
          steps: { orderBy: stepOrder, select: { id: true } },
          memberships: { where: { userId: person.id, status: 'member' }, select: { status: true } },
        },
      },
    },
  })
  if (!inHub(person)) return null
  if (!step || statusIn(step.group, step.group.memberships) !== 'member') return null
  if (done) {
    // ON CONFLICT DO NOTHING: a second click on Mark done finds the step done already.
    await prisma.stepProgress.createMany({
      data: [{ userId: person.id, stepId }],
      skipDuplicates: true,
    })
  } else {
    await prisma.stepProgress.deleteMany({ where: { userId: person.id, stepId } })
  }
  const { kind, slug, steps } = step.group
  return { kind, slug, number: steps.findIndex(({ id }) => id === stepId) + 1 }
}
