import { FEEDBACK_PER_DAY, type FeedbackContent } from '@/lib/feedback'
import type { Person } from './people'
import { prisma } from './prisma'
import { isAdmin } from './rules'

// The feedback button (rule 18): anyone signed in sends, in the hub or before it (the project
// ",create hub v2", Spec 6), and admins alone read.

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Rule 18: stores what the person wrote, with its kind, unless they have sent
 * `FEEDBACK_PER_DAY` in the last 24 hours already: then 'limit', and nothing is stored.
 */
export async function sendFeedback(
  person: Person,
  { kind, text, page }: FeedbackContent,
): Promise<'sent' | 'limit'> {
  const recent = await prisma.feedback.count({
    where: { userId: person.id, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
  })
  if (recent >= FEEDBACK_PER_DAY) return 'limit'
  await prisma.feedback.create({ data: { userId: person.id, kind, text, page } })
  return 'sent'
}

/** Rule 18: every feedback, newest first, with who sent it; null for anybody but admins. */
export async function listFeedback(person: Person) {
  if (!isAdmin(person)) return null
  return prisma.feedback.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      kind: true,
      text: true,
      page: true,
      createdAt: true,
      user: { select: { id: true, name: true, email: true } },
    },
  })
}
