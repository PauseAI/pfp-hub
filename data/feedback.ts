import { FEEDBACK_PER_DAY, type FeedbackContent } from '@/lib/feedback'
import type { Person } from './people'
import { prisma } from './prisma'
import { isAdmin, writesTo } from './rules'

// The feedback button (rule 18): anyone signed in sends, in the hub or before it (the project
// ",create hub v2", Spec 6); admins alone read it, and since 2026-11-29 resolve it, which keeps
// who did, and count what is open.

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

const SHOWN = {
  id: true,
  kind: true,
  text: true,
  page: true,
  createdAt: true,
  resolvedAt: true,
  user: { select: { id: true, name: true, email: true, standing: true, isAdmin: true } },
  resolvedBy: { select: { name: true, email: true } },
} as const

/**
 * Rule 18: every feedback, with who sent it: what is open, newest first, and what an admin
 * resolved, the last resolved first, with who resolved it (nobody on what was resolved before
 * that was recorded, or by an account deleted since), and whether the admin answers it in a
 * DM with its writer (`dm`: both have messaging, rule 62; "Reply in a DM"). Null for anybody
 * but admins.
 */
export async function listFeedback(person: Person) {
  if (!isAdmin(person)) return null
  const [open, resolved] = await Promise.all([
    prisma.feedback.findMany({
      where: { resolvedAt: null },
      orderBy: { createdAt: 'desc' },
      select: SHOWN,
    }),
    prisma.feedback.findMany({
      where: { resolvedAt: { not: null } },
      orderBy: [{ resolvedAt: 'desc' }, { createdAt: 'desc' }],
      select: SHOWN,
    }),
  ])
  const answered = (list: typeof open) =>
    list.map((one) => ({ ...one, dm: writesTo(person, one.user) }))
  return { open: answered(open), resolved: answered(resolved) }
}

/**
 * Rule 18: how many feedbacks are open: the number on the admins' "Feedback". Null for anybody
 * else.
 */
export async function countOpenFeedback(person: Person): Promise<number | null> {
  if (!isAdmin(person)) return null
  return prisma.feedback.count({ where: { resolvedAt: null } })
}

/**
 * Rule 18: an admin marks a feedback resolved, as its resolver, or open again, which forgets
 * who resolved it. False where nothing changed: for anybody but admins, a feedback that is not
 * there, or one that stood so already.
 */
export async function setFeedbackResolved(
  person: Person,
  id: string,
  resolved: boolean,
): Promise<boolean> {
  if (!isAdmin(person)) return false
  const { count } = await prisma.feedback.updateMany({
    where: { id, resolvedAt: resolved ? null : { not: null } },
    data: resolved
      ? { resolvedAt: new Date(), resolvedById: person.id }
      : { resolvedAt: null, resolvedById: null },
  })
  return count > 0
}
