import type { Prisma } from '@/generated/prisma/client'
import type { Person } from './people'
import { prisma } from './prisma'
import { IN_HUB, isAdmin } from './rules'

// Who is in the hub (the project ",create hub v2", Spec 6 to 11; rules 22 to 28 of
// data/rules.ts): applying and its review, the invitation of whoever a lead had accepted, the
// trial month and its request, taking a person out, and what is deleted of a rejected
// applicant. `users.standing` says where a person stands; an application to the hub and a
// request to become a member are rows of `requests` (kinds `hub` and `member`), and
// `standing` is `applied` exactly while the person's `hub` request waits: each function here
// writes the two in one transaction. Direct links: data/direct-links.ts.

const DAY_MS = 86_400_000

/** The trial month (Spec 9): this many days from `accepted_at`. */
export const TRIAL_DAYS = 30
/** A decision can be undone, and what a rejected applicant wrote is kept, this many days (Spec 7). */
export const KEPT_DAYS = 30

type Tx = Prisma.TransactionClient

/** A person's own requests: an application to the hub, a request to become a member. */
const OF_PEOPLE = ['hub', 'member'] as const

// Rule 23: the answers the application requires (lib/profile.ts, `hasAnswers`), as a filter.
const ANSWERED = {
  about: { not: null },
  whyAiRisk: { not: null },
  experience: { not: null },
  hours: { not: null },
  beenToEvent: { not: null },
  interests: { isEmpty: false },
} satisfies Prisma.UserWhereInput

/** A request that waits anew: sent now, and decided by nobody. */
const waiting = (senderId: string) => ({
  status: 'pending' as const,
  senderId,
  createdAt: new Date(),
  decidedAt: null,
  decidedById: null,
})

/**
 * Rule 23: whoever has signed up applies to the hub with the answers on their row: the
 * application waits, in the row of an earlier one if they were rejected before. False,
 * changing nothing, for anybody else and while an answer is missing.
 */
export function applyToHub(person: Person): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: person.id, standing: 'signed_up', ...ANSWERED },
      data: { standing: 'applied' },
    })
    if (count === 0) return false
    await tx.request.upsert({
      where: { kind_userId: { kind: 'hub', userId: person.id } },
      create: { kind: 'hub', userId: person.id, ...waiting(person.id) },
      update: waiting(person.id),
    })
    return true
  })
}

/**
 * Lets a person into the hub without an application, as a trial member from now (rules 24 and
 * 25): an application of theirs to the hub, waiting or rejected, is settled with that. False
 * for whoever is not `from` one of these standings, who stays as they were.
 */
export async function enterHub(
  tx: Tx,
  userId: string,
  from: Person['standing'][],
  directLinkId?: string,
): Promise<boolean> {
  const { count } = await tx.user.updateMany({
    where: { id: userId, standing: { in: from } },
    data: { standing: 'trial', acceptedAt: new Date(), directLinkId },
  })
  if (count > 0) await tx.request.deleteMany({ where: { kind: 'hub', userId } })
  return count > 0
}

/**
 * Rule 24: whoever is invited lets themselves in: a trial member at once. False, changing
 * nothing, for anybody else.
 */
export function acceptInvitation(person: Person): Promise<boolean> {
  return prisma.$transaction((tx) => enterHub(tx, person.id, ['invited']))
}

/** Rule 26: whether a trial member's first month is over. */
export function monthOver(person: Pick<Person, 'standing' | 'acceptedAt'>, now = new Date()) {
  const since = person.acceptedAt?.getTime() ?? NaN
  return person.standing === 'trial' && now.getTime() - since >= TRIAL_DAYS * DAY_MS
}

/**
 * Rule 26: where a trial member stands with their month: it runs, it is `over` (they may ask
 * to become a member, also again after a Decline), or their request waits (`requested`). Null
 * for anybody else.
 */
export async function trialMonthOf(
  person: Person,
): Promise<'running' | 'over' | 'requested' | null> {
  if (person.standing !== 'trial') return null
  if (!monthOver(person)) return 'running'
  const asked = await prisma.request.count({
    where: { kind: 'member', userId: person.id, status: 'pending' },
  })
  return asked > 0 ? 'requested' : 'over'
}

/**
 * Rule 26: a trial member whose month is over asks to become a member: the request waits,
 * in the row of an earlier one that was declined. False, changing nothing, for anybody else
 * and for one that waits already.
 */
export async function requestMembership(person: Person): Promise<boolean> {
  if (!monthOver(person)) return false
  const created = await prisma.request.createMany({
    data: [{ kind: 'member', userId: person.id, senderId: person.id }],
    skipDuplicates: true,
  })
  if (created.count > 0) return true
  const again = await prisma.request.updateMany({
    where: { kind: 'member', userId: person.id, status: 'rejected' },
    data: waiting(person.id),
  })
  return again.count > 0
}

// Rules 16 and 23: what admins read of whoever applies or asks: all the application says,
// with their address.
const applicant = {
  id: true,
  name: true,
  email: true,
  state: true,
  standing: true,
  acceptedAt: true,
  about: true,
  whyAiRisk: true,
  interests: true,
  wantedWork: true,
  experience: true,
  hours: true,
  beenToEvent: true,
  whichEvent: true,
} satisfies Prisma.UserSelect

/**
 * Rules 23 and 26: the applications to the hub and the requests to become a member, for
 * admins: those that wait, oldest first, each with all it says; and those decided in the
 * last `KEPT_DAYS` days, newest first, which can be undone. Null for anybody else.
 */
export async function listRequests(person: Person, now = new Date()) {
  if (!isAdmin(person)) return null
  const rows = await prisma.request.findMany({
    where: {
      kind: { in: [...OF_PEOPLE] },
      OR: [
        { status: 'pending' },
        { decidedAt: { gt: new Date(now.getTime() - KEPT_DAYS * DAY_MS) } },
      ],
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      kind: true,
      status: true,
      createdAt: true,
      decidedAt: true,
      decidedBy: { select: { id: true, name: true } },
      user: { select: applicant },
    },
  })
  // A person's request goes with the person: `user` is always there.
  const requests = rows.flatMap(({ user, ...request }) => (user ? [{ ...request, user }] : []))
  return {
    waiting: requests.filter((request) => request.status === 'pending'),
    decided: requests
      .filter((request) => request.status !== 'pending')
      .sort((a, b) => (b.decidedAt?.getTime() ?? 0) - (a.decidedAt?.getTime() ?? 0)),
  }
}

export type RequestDecision = {
  kind: (typeof OF_PEOPLE)[number]
  status: 'accepted' | 'rejected'
  person: { id: string; email: string; name: string }
}

/**
 * Rules 23 and 26: an admin accepts or rejects an application to the hub, or a request to
 * become a member, that waits. Accepted, an applicant is a trial member from now, and a trial
 * member a member; rejected, an applicant is signed up again and a trial member stays one.
 * Returns what its email needs; null, changing nothing, for anybody else and for a request
 * that waits no more.
 */
export async function decideRequest(
  person: Person,
  requestId: string,
  status: 'accepted' | 'rejected',
): Promise<RequestDecision | null> {
  if (!isAdmin(person)) return null
  return prisma.$transaction(async (tx) => {
    // Only the row that still waits: of two who decide at once, the first one's stands.
    const { count } = await tx.request.updateMany({
      where: { id: requestId, kind: { in: [...OF_PEOPLE] }, status: 'pending' },
      data: { status, decidedAt: new Date(), decidedById: person.id },
    })
    if (count === 0) return null
    const { kind, user } = await tx.request.findUniqueOrThrow({
      where: { id: requestId },
      select: { kind: true, user: { select: { id: true, email: true, name: true } } },
    })
    if (!user || (kind !== 'hub' && kind !== 'member')) return null
    if (kind === 'hub') {
      await tx.user.updateMany({
        where: { id: user.id, standing: 'applied' },
        data:
          status === 'accepted'
            ? { standing: 'trial', acceptedAt: new Date() }
            : { standing: 'signed_up' },
      })
    } else if (status === 'accepted') {
      await tx.user.updateMany({
        where: { id: user.id, standing: 'trial' },
        data: { standing: 'member' },
      })
    }
    return { kind, status, person: user }
  })
}

// Rule 27: whom nobody takes out of the hub: an admin, and who leads a group.
const REMOVABLE = {
  ...IN_HUB,
  isAdmin: false,
  ledGroups: { none: {} },
} satisfies Prisma.UserWhereInput

/**
 * What ends when a person leaves the hub (Spec 10): their memberships and applications, a
 * request of theirs to become a member, and whose their open tasks are (Spec 14.7). The
 * steps they marked done stay marked, as when a member is removed.
 */
async function endAllOf(tx: Tx, userId: string): Promise<void> {
  await tx.membership.deleteMany({ where: { userId } })
  await tx.request.deleteMany({ where: { kind: 'member', userId } })
  await tx.task.updateMany({
    where: { assigneeId: userId, done: false },
    data: { assigneeId: null },
  })
}

/**
 * Rules 23 and 26: an admin undoes a decision of the last `KEPT_DAYS` days: the request waits
 * again, and nobody is emailed. Whoever was accepted into the hub is out of it, with all that
 * ends then (rule 27), and applied again; whoever was rejected is applied again; a member by
 * a request is a trial member again. Returns whose it is, for their Discord roles; null,
 * changing nothing, for anybody else, for a request that waits, and where the person is no
 * longer what the decision made them (an admin or a lead since, taken out since).
 */
export async function undoRequest(
  person: Person,
  requestId: string,
  now = new Date(),
): Promise<{ userId: string } | null> {
  if (!isAdmin(person)) return null
  return prisma.$transaction(async (tx) => {
    const decided = {
      id: requestId,
      kind: { in: [...OF_PEOPLE] },
      status: { not: 'pending' },
      decidedAt: { gt: new Date(now.getTime() - KEPT_DAYS * DAY_MS) },
    } satisfies Prisma.RequestWhereInput
    const request = await tx.request.findFirst({
      where: decided,
      select: { kind: true, status: true, userId: true },
    })
    if (!request?.userId) return null
    const { kind, status, userId } = request
    if (kind === 'hub') {
      const was = status === 'accepted' ? REMOVABLE : { standing: 'signed_up' as const }
      const { count } = await tx.user.updateMany({
        where: { id: userId, ...was },
        data: { standing: 'applied', acceptedAt: null, directLinkId: null },
      })
      if (count === 0) return null
      if (status === 'accepted') await endAllOf(tx, userId)
    } else if (status === 'accepted') {
      const { count } = await tx.user.updateMany({
        where: { id: userId, standing: 'member' },
        data: { standing: 'trial' },
      })
      if (count === 0) return null
    }
    await tx.request.updateMany({
      where: decided,
      data: { status: 'pending', decidedAt: null, decidedById: null },
    })
    return { userId }
  })
}

/**
 * Rule 27: whether an admin may take this person out of the hub: they are in it, no admin,
 * and lead nothing. False for anybody but an admin.
 */
export async function canTakeOut(person: Person, userId: string): Promise<boolean> {
  if (!isAdmin(person)) return false
  return (await prisma.user.count({ where: { id: userId, ...REMOVABLE } })) > 0
}

/**
 * Rule 27: an admin takes a person out of the hub: all that ends then ends (`endAllOf`), and
 * they are signed up again, on record as rejected, so that what they wrote goes after 30 days
 * like a rejected applicant's (rule 28) and an Undo puts the decision back before the admins.
 * Nobody is emailed; their Discord roles end with the memberships (the caller's
 * `syncRolesLogged`). False, changing nothing, for anybody but an admin, and for a person who
 * is not in the hub, is an admin or leads a group.
 */
export async function takeOut(person: Person, userId: string): Promise<boolean> {
  if (!isAdmin(person)) return false
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: userId, ...REMOVABLE },
      data: { standing: 'signed_up', acceptedAt: null, directLinkId: null },
    })
    if (count === 0) return false
    await endAllOf(tx, userId)
    const rejected = { status: 'rejected', decidedAt: new Date(), decidedById: person.id } as const
    await tx.request.upsert({
      where: { kind_userId: { kind: 'hub', userId } },
      create: { kind: 'hub', userId, senderId: userId, ...rejected },
      update: rejected,
    })
    return true
  })
}

/**
 * Rule 28: deletes what whoever was rejected `KEPT_DAYS` days ago or longer wrote: the
 * application's answers on their row, their applications to projects and teams with what they
 * hold, and the record of the rejection. Not of whoever has applied again or got in since.
 * Returns how many people it was. Run once an hour (instrumentation.ts); no signed-in person
 * runs it, so no access rule applies.
 */
export function forgetRejected(now = new Date()): Promise<number> {
  const old = {
    kind: 'hub',
    status: 'rejected',
    decidedAt: { lte: new Date(now.getTime() - KEPT_DAYS * DAY_MS) },
  } satisfies Prisma.RequestWhereInput
  const rejected = {
    standing: 'signed_up',
    requests: { some: old },
  } satisfies Prisma.UserWhereInput
  return prisma.$transaction(async (tx) => {
    await tx.membership.deleteMany({ where: { status: { not: 'member' }, user: rejected } })
    await tx.membership.updateMany({
      where: { user: rejected },
      data: { applicationText: null, applicationAnswers: [] },
    })
    const { count } = await tx.user.updateMany({
      where: rejected,
      data: {
        about: null,
        whyAiRisk: null,
        interests: [],
        wantedWork: null,
        experience: null,
        hours: null,
        beenToEvent: null,
        whichEvent: null,
      },
    })
    await tx.request.deleteMany({ where: { ...old, user: { standing: 'signed_up' } } })
    return count
  })
}
