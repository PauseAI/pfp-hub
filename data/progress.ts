import type { GroupKind } from '@/generated/prisma/client'
import { dayOfDate, hasPassed } from '@/lib/days'
import { inCommunity, stepOrder } from './groups'
import type { Person } from './people'
import { prisma } from './prisma'
import { inHub, statusIn } from './rules'

/**
 * Rule 8: a member marks a step of their quest as done by them, or as not done again;
 * everyone a step of Get started (rule 7), and whoever is in a local community a step of the
 * quest that comes with one (rule 30). A step that asks for a report is marked done with
 * `report`, which is saved with the mark (rule 37): without one it stays as it is. An event
 * whose day has passed is done no more, a workshop excepted (rule 37). Returns
 * where the step is (its group, and its number among the group's steps), or null, changing
 * nothing, if there is no such step, the person is not a member of its group, which a
 * template has none of (rule 30), or the report is missing.
 */
export async function setStepDone(
  person: Person,
  stepId: string,
  done: boolean,
  report: string | null = null,
): Promise<{ kind: GroupKind; slug: string; number: number } | null> {
  if (!inHub(person)) return null
  const step = await prisma.step.findUnique({
    where: { id: stepId },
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
          steps: { orderBy: stepOrder, select: { id: true } },
          memberships: { where: { userId: person.id, status: 'member' }, select: { status: true } },
        },
      },
    },
  })
  if (!step || step.group.template) return null
  const { group } = step
  const enrolled = group.enrolls === 'communities' && (await inCommunity(person))
  if (statusIn(group, group.memberships, enrolled) !== 'member') return null
  if (done) {
    if (hasPassed({ ...step, day: dayOfDate(step.day) })) return null
    const asked = step.reportQuestion !== ''
    if (asked && !report) return null
    // ON CONFLICT DO NOTHING: a second click on Mark done finds the step done already.
    await prisma.stepProgress.createMany({
      data: [{ userId: person.id, stepId, report: asked ? report : null }],
      skipDuplicates: true,
    })
  } else {
    await prisma.stepProgress.deleteMany({ where: { userId: person.id, stepId } })
  }
  const { kind, slug, steps } = group
  return { kind, slug, number: steps.findIndex(({ id }) => id === stepId) + 1 }
}
