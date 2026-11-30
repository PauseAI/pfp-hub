import { Prisma } from '@/generated/prisma/client'
import { FEEDBACK_PER_DAY, type FeedbackContent } from '@/lib/feedback'
import { feedbackAnswers, type FeedbackAnswer } from './messages'
import type { Person } from './people'
import { prisma } from './prisma'
import { isAdmin, writesTo } from './rules'

// The feedback button (rule 18): anyone signed in sends, in the hub or before it (the project
// ",create hub v2", Spec 6); admins alone read it, and since 2026-11-29 resolve it, which keeps
// who did, and count what is open; since 2026-11-30 they reply to it by email, and each reply is
// kept, once its email went: who sent it, when, and its text (the vault's item `let admins reply
// to feedback by email from the hub`, Spec 7); and they read who answered it in a DM, and when
// (Spec 8 there), which is messaging's to say (`feedbackAnswers`).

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
  replies: {
    orderBy: { sentAt: 'asc' },
    select: { text: true, sentAt: true, author: { select: { name: true, email: true } } },
  },
} as const

/**
 * A reply to a piece of feedback as Feedback shows it: by email, with its text as it went (none
 * of one from before the hub kept the texts) and who sent it (nobody once that admin's account
 * is deleted), or in a DM, whose words are its two people's (rule 57).
 */
export type Reply =
  | { how: 'email'; by: string | null; at: Date; text: string | null }
  | { how: 'dm'; by: string; at: Date }

type Sent = { text: string | null; sentAt: Date; author: { name: string; email: string } | null }

/** A feedback's replies by email and its answers in a DM as one list, in the order they went. */
function repliesOf(sent: Sent[], inDms: FeedbackAnswer[]): Reply[] {
  const replies: Reply[] = [
    ...sent.map(({ text, sentAt, author }) => ({
      how: 'email' as const,
      by: author && (author.name || author.email),
      at: sentAt,
      text,
    })),
    ...inDms.map(({ by, at }) => ({ how: 'dm' as const, by, at })),
  ]
  return replies.sort((a, b) => a.at.getTime() - b.at.getTime())
}

/**
 * Rule 18: every feedback, with who sent it: what is open, newest first, and what an admin
 * resolved, the last resolved first, with who resolved it (nobody on what was resolved before
 * that was recorded, or by an account deleted since), its replies in the order they went
 * (`replies`: each by email with its text, and, for an admin who has messaging, who answered it
 * in a DM and when), and whether the admin answers it in a DM with its writer (`dm`: both have
 * messaging, rule 62; "Reply in a DM"), or else by email ("Reply by email"). Null for anybody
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
  // Who answered which in a DM is messaging's to say, and nothing to whoever has none (rule 62).
  const ids = [...open, ...resolved].map(({ id }) => id)
  const inDms = (await feedbackAnswers(person, ids)) ?? {}
  const shown = (list: typeof open) =>
    list.map(({ replies, ...one }) => ({
      ...one,
      dm: writesTo(person, one.user),
      replies: repliesOf(replies, inDms[one.id] ?? []),
    }))
  return { open: shown(open), resolved: shown(resolved) }
}

/** What the reply to a piece of feedback needs: whom it goes to, and what they wrote, when. */
export type FeedbackReply = {
  writer: { name: string; email: string }
  text: string
  createdAt: Date
}

/**
 * Rule 18: what an admin's reply by email to a piece of feedback needs (the vault's item `let
 * admins reply to feedback by email from the hub`, Spec 2): whom it goes to, and what they
 * wrote, when. Null for anybody but admins, a feedback that is not there, and one they answer
 * in a DM (`writesTo`: "Reply in a DM", Spec 4 there). It keeps nothing: `noteReply` does, once
 * the email was handed over.
 */
export async function feedbackToReply(person: Person, id: string): Promise<FeedbackReply | null> {
  if (!isAdmin(person)) return null
  const feedback = await prisma.feedback.findUnique({
    where: { id },
    select: { text: true, createdAt: true, user: { select: SHOWN.user.select } },
  })
  if (!feedback || writesTo(person, feedback.user)) return null
  const { name, email } = feedback.user
  return { writer: { name, email }, text: feedback.text, createdAt: feedback.createdAt }
}

/**
 * Rule 18: an admin replied to a piece of feedback by email, now, its email handed over
 * (`feedbackToReply` said whom to): it keeps the reply, who sent it, when, and `text` as it went
 * (Spec 7 there), and resolves nothing. `key` is its form's, a UUID (`readKey`), and the reply's
 * id: a form that arrives twice, whose email Resend sends once under the same key, is one
 * reply. False, changing nothing, for anybody but admins and a feedback that is gone meanwhile,
 * with its writer's account.
 */
export async function noteReply(
  person: Person,
  id: string,
  key: string,
  text: string,
): Promise<boolean> {
  if (!isAdmin(person)) return false
  try {
    await prisma.feedbackReply.createMany({
      data: [{ id: key, feedbackId: id, authorId: person.id, text }],
      skipDuplicates: true,
    })
    return true
  } catch (error) {
    // P2003: the feedback is gone.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return false
    }
    throw error
  }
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
