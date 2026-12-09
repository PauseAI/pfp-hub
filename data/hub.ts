import type { Prisma } from '@/generated/prisma/client'
import { HEARD_FROM, type HeardFrom } from '@/lib/profile'
import type { Person } from './people'
import { prisma } from './prisma'
import { IN_HUB, isAdmin } from './rules'

// Who is in the hub (the project ",create hub v2", Spec 6 to 11; rules 22 to 28 of
// data/rules.ts): applying and its review, with the texts of the welcome that an acceptance
// sends, the invitation of whoever a lead had accepted, the trial month and its request, taking
// a person out, and what is deleted of a rejected applicant. `users.standing`
// says where a person stands; an application to the hub and a request to become a member are
// rows of `requests` (kinds `hub` and `member`), and `standing` is `applied` exactly while
// the person's `hub` request waits: each function here writes the two in one transaction.
// Direct links: data/direct-links.ts.

const DAY_MS = 86_400_000

/** The trial month (Spec 9): this many days from `accepted_at`. */
export const TRIAL_DAYS = 30
/** What a rejected applicant wrote is kept this many days (Spec 7). */
export const KEPT_DAYS = 30

type Tx = Prisma.TransactionClient

/** A person's own requests: an application to the hub, a request to become a member. */
const OF_PEOPLE = ['hub', 'member'] as const

// Rule 23: the answers the application requires (lib/profile.ts, `hasAnswers`), as a filter:
// of how they heard about us at least one, and with "Other" its line.
const ANSWERED = {
  about: { not: null },
  whyAiRisk: { not: null },
  hours: { not: null },
  beenToEvent: { not: null },
  interests: { isEmpty: false },
  heardFrom: { isEmpty: false },
  NOT: { heardFrom: { has: 'other' }, heardFromOther: null },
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
 * Rule 25: whom a direct link turns away, as a filter on people: whoever an admin rejected or
 * took out of the hub in the last `KEPT_DAYS` days, also once they have applied again (an
 * application sent again keeps the day of the rejection before it, `applyToHub`). Their way in
 * is the application, as if they had no link: a forwarded link undoes no human's no.
 */
export const turnedAway = (now = new Date()) =>
  ({
    requests: {
      some: {
        kind: 'hub',
        status: { in: ['rejected', 'pending'] },
        decidedAt: { gt: new Date(now.getTime() - KEPT_DAYS * DAY_MS) },
      },
    },
  }) satisfies Prisma.UserWhereInput

/**
 * Rule 23: whoever has signed up applies to the hub with the answers on their row: the
 * application waits, in the row of an earlier one if they were rejected before, which keeps
 * when and by whom that one was rejected (`turnedAway`) until this one is decided. False,
 * changing nothing, for anybody else and while an answer is missing.
 */
export function applyToHub(person: Person): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id: person.id, standing: 'signed_up', ...ANSWERED },
      data: { standing: 'applied' },
    })
    if (count === 0) return false
    const sent = { status: 'pending' as const, senderId: person.id, createdAt: new Date() }
    await tx.request.upsert({
      where: { kind_userId: { kind: 'hub', userId: person.id } },
      create: { kind: 'hub', userId: person.id, ...sent },
      // Sent again, it keeps when and by whom the one before it was rejected.
      update: sent,
    })
    return true
  })
}

/**
 * Lets a person into the hub without an application, as a trial member from now (rules 24 and
 * 25): an application of theirs to the hub, waiting or rejected, is settled with that. False
 * for whoever is not `from` one of these standings, who stays as they were, and through a
 * direct link (`directLinkId`) for whoever it turns away (`turnedAway`).
 */
export async function enterHub(
  tx: Tx,
  userId: string,
  from: Person['standing'][],
  directLinkId?: string,
): Promise<boolean> {
  const { count } = await tx.user.updateMany({
    where: { id: userId, standing: { in: from }, ...(directLinkId && { NOT: turnedAway() }) },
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
  heardFrom: true,
  heardFromOther: true,
  heardFromSearch: true,
} satisfies Prisma.UserSelect

/**
 * Rules 23 and 26: the applications to the hub and the requests to become a member that
 * wait, for admins, oldest first, each with all it says. What is decided leaves their list
 * (Spec 19). Null for anybody else.
 */
export async function listRequests(person: Person) {
  if (!isAdmin(person)) return null
  const rows = await prisma.request.findMany({
    where: { kind: { in: [...OF_PEOPLE] }, status: 'pending' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, kind: true, createdAt: true, user: { select: applicant } },
  })
  // A person's request goes with the person: `user` is always there.
  return rows.flatMap(({ user, ...request }) => (user ? [{ ...request, user }] : []))
}

/**
 * Rule 23: the past applications to the hub, for admins to read: those decided, newest first,
 * each with all it says, what was decided, when and by whom. A rejected one goes after
 * `KEPT_DAYS` with what its applicant wrote (rule 28), and whoever an admin took out of the
 * hub stands as rejected (rule 27). Null for anybody else.
 */
export async function listPastApplications(person: Person) {
  if (!isAdmin(person)) return null
  const rows = await prisma.request.findMany({
    where: { kind: 'hub', status: { not: 'pending' } },
    orderBy: [{ decidedAt: { sort: 'desc', nulls: 'last' } }, { id: 'asc' }],
    select: {
      id: true,
      status: true,
      createdAt: true,
      decidedAt: true,
      decidedBy: { select: { id: true, name: true } },
      user: { select: applicant },
    },
  })
  return rows.flatMap(({ user, ...request }) => (user ? [{ ...request, user }] : []))
}

/**
 * Rule 23: how people heard about us (since 2026-11-30, the vault's item "add how did you hear
 * about us after signup"), for admins: how many answered; how many picked each answer, in the
 * application's order, where one may pick several; what those who picked "Other" wrote, and
 * what those who picked "Web search" searched for (since 2026-12-09), each with who and the day
 * they applied, newest first; and how many came in through a direct link, which asks none of
 * it. Of what stands: a rejected applicant's answers go after `KEPT_DAYS` (rule 28). Null for
 * anybody else.
 */
export async function countHeardFrom(person: Person) {
  if (!isAdmin(person)) return null
  const [answers, byLink] = await Promise.all([
    prisma.user.findMany({
      where: { heardFrom: { isEmpty: false } },
      select: {
        id: true,
        name: true,
        heardFrom: true,
        heardFromOther: true,
        heardFromSearch: true,
        requests: { where: { kind: 'hub' }, select: { createdAt: true } },
      },
    }),
    prisma.user.count({ where: { directLinkId: { not: null } } }),
  ])
  const picked = (Object.keys(HEARD_FROM) as HeardFrom[]).map((key) => ({
    key,
    count: answers.filter(({ heardFrom }) => heardFrom.includes(key)).length,
  }))
  // What they wrote below the answer `key`, newest first.
  const written = (key: HeardFrom, line: 'heardFromOther' | 'heardFromSearch') =>
    answers
      .flatMap(({ id, name, heardFrom, requests, ...lines }) => {
        const text = lines[line]
        return heardFrom.includes(key) && text
          ? [{ id, name, text, appliedAt: requests[0]?.createdAt ?? null }]
          : []
      })
      .sort((a, b) => (b.appliedAt?.getTime() ?? 0) - (a.appliedAt?.getTime() ?? 0))
  const other = written('other', 'heardFromOther')
  const searched = written('web_search', 'heardFromSearch')
  return { answered: answers.length, picked, other, searched, byLink }
}

export type RequestDecision = {
  /** The request's. */
  id: string
  kind: (typeof OF_PEOPLE)[number]
  status: 'accepted' | 'rejected'
  person: { id: string; email: string; name: string }
  /** When it was decided: of an acceptance into the hub, the key of its welcome with the id. */
  decidedAt: Date
}

/**
 * Rules 23 and 26: an admin accepts or rejects an application to the hub, or a request to
 * become a member, that waits; of the kind `only` alone where it is given. An acceptance that
 * names none is of a request to become a member: an application to the hub is accepted by its
 * name alone, from the page that sends the admin's welcome with it, never by the one click
 * (the vault's item `make the hub's acceptance email a personal welcome from the admin who
 * accepted`, Spec 1 and 2). Accepted, an applicant is a trial member from now, and a trial member
 * a member; rejected, an applicant is signed up again and a trial member stays one. Returns what
 * its email needs; null, changing nothing, for anybody else and for a request that waits no
 * more, or is of another kind.
 */
export async function decideRequest(
  person: Person,
  requestId: string,
  status: 'accepted' | 'rejected',
  only?: (typeof OF_PEOPLE)[number],
): Promise<RequestDecision | null> {
  if (!isAdmin(person)) return null
  const kinds = only ?? (status === 'accepted' ? 'member' : { in: [...OF_PEOPLE] })
  const decidedAt = new Date()
  return prisma.$transaction(async (tx) => {
    // Only the row that still waits: of two who decide at once, the first one's stands.
    const { count } = await tx.request.updateMany({
      where: { id: requestId, kind: kinds, status: 'pending' },
      data: { status, decidedAt, decidedById: person.id },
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
    return { id: requestId, kind, status, person: user, decidedAt }
  })
}

/** The one row of the welcome's text for everyone. */
const SHARED_WELCOME = 1

/**
 * Rule 23: the welcome's text for everyone (the vault's item `make the hub's acceptance email a
 * personal welcome from the admin who accepted`, Spec 9), which admins alone read: what the Accept
 * of an application to the hub loads, of every admin who uses no version of their own. Empty
 * where there is none (the migration `shared_welcome` wrote it); null for anybody else.
 */
export async function getSharedWelcome(person: Person): Promise<string | null> {
  if (!isAdmin(person)) return null
  const row = await prisma.sharedWelcome.findUnique({ where: { id: SHARED_WELCOME } })
  return row?.text ?? ''
}

/**
 * Rule 23: any admin changes the welcome's text for everyone (Spec 9), slots in square brackets
 * and all. False, changing nothing, for anybody else.
 */
export async function setSharedWelcome(person: Person, text: string): Promise<boolean> {
  if (!isAdmin(person)) return false
  await prisma.sharedWelcome.upsert({
    where: { id: SHARED_WELCOME },
    create: { id: SHARED_WELCOME, text },
    update: { text },
  })
  return true
}

/**
 * Rule 23: an admin saves their own version of the welcome that their Accept of an application to
 * the hub sends (Spec 10): on their own row, which only they read; null turns it off, and theirs
 * is the text for everyone again. False, changing nothing, for anybody else.
 */
export async function setOwnWelcome(person: Person, text: string | null): Promise<boolean> {
  if (!isAdmin(person)) return false
  // An admin still, as the statement runs.
  const { count } = await prisma.user.updateMany({
    where: { id: person.id, isAdmin: true, ...IN_HUB },
    data: { welcomeText: text },
  })
  return count > 0
}

// Rule 27: whom nobody takes out of the hub: an admin, and who leads a group.
const REMOVABLE = {
  ...IN_HUB,
  isAdmin: false,
  ledGroups: { none: {} },
} satisfies Prisma.UserWhereInput

/**
 * What ends when a person leaves the hub (Spec 10): their memberships and applications, a
 * request of theirs to become a member, and their place on each of their tasks that is not
 * done (Spec 14.7). The steps they marked done stay marked, as when a member is removed.
 */
async function endAllOf(tx: Tx, userId: string): Promise<void> {
  await tx.membership.deleteMany({ where: { userId } })
  await tx.request.deleteMany({ where: { kind: 'member', userId } })
  await tx.taskPerson.deleteMany({ where: { userId, task: { done: false } } })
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
 * like a rejected applicant's (rule 28), and the past applications say who took them out.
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
 * hold, and the record of the rejection; the pages they opened (`page_views`); and, last, what
 * history has of them (the migration `history`), which each line before it writes to. Not of
 * whoever has applied again or got in since. Returns how many people it was. Run once an hour
 * (instrumentation.ts); no signed-in person runs it, so no access rule applies.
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
    const forgotten = await tx.user.updateManyAndReturn({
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
        heardFrom: [],
        heardFromOther: null,
        heardFromSearch: null,
      },
      select: { id: true },
    })
    await tx.request.deleteMany({ where: { ...old, user: { standing: 'signed_up' } } })
    if (forgotten.length > 0) {
      const people = forgotten.map(({ id }) => id)
      await tx.pageView.deleteMany({ where: { userId: { in: people } } })
      await tx.$executeRaw`SELECT history_forget(${people}::text[])`
    }
    return forgotten.length
  })
}
