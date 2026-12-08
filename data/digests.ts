import type { Digest } from '@/generated/prisma/client'
import { dayOfDate, lastDigestDay, MORNING, momentIn } from '@/lib/days'
import { timeZoneOf } from '@/lib/map'
import type { Person } from './people'
import { prisma } from './prisma'
import { listNewProjects, type ProjectCard } from './projects'
import { getsDigest, withDigest } from './rules'

// The email of the hub's new projects (rule 69 of data/rules.ts; the vault's item "send a weekly
// digest of new hub projects"): how often each person wants it, what it lists for them, and the
// claims and tries of its loop (lib/digests.ts), which hold, as those of messaging's emails do
// (data/messages.ts), that each goes once, whatever a deploy, a restart or a second process does:
// a claim is a row of `project_digests`, one per person and Monday, which a second process cannot
// make again, and a try holds its row for a while and goes under an idempotency key that changes
// only after the transport refused it, so that a try whose answer was lost goes again under the
// same key, which Resend sends once.

/** How long a try holds its email; another process takes it up only after. */
const LEASE = 2 * 60_000
/** An email that has not gone a day after it was claimed is given up. */
const GIVE_UP = 86_400_000
/** How far back the loop looks for a person's last email: six weeks, which take in a month's. */
const SEEN = 42 * 86_400_000

/** Rule 69: the default, while somebody has set nothing: weekly, never for whoever unsubscribed from the newsletter. */
export const digestDefault = ({
  newsletterUnsubscribedAt,
}: Pick<Person, 'newsletterUnsubscribedAt'>): Digest =>
  newsletterUnsubscribedAt ? 'never' : 'weekly'

/** Rule 69: how often the person gets the email: as they set it, else by default. */
export const frequencyOf = (
  person: Pick<Person, 'projectDigest' | 'newsletterUnsubscribedAt'>,
): Digest => person.projectDigest ?? digestDefault(person)

/** A person's setting of the email, as their profile and the page an email's link opens show it. */
export type DigestSetting = { frequency: Digest; byDefault: Digest }

/** Rule 69: the person's setting of the email; null for whoever gets none. */
export function digestOf(person: Person): DigestSetting | null {
  if (!getsDigest(person)) return null
  return { frequency: frequencyOf(person), byDefault: digestDefault(person) }
}

/**
 * Rule 69: sets how often the person gets the email, on their profile, on the page an email's
 * link opens and by its one click. False, changing nothing, for whoever gets none.
 */
export async function setDigest(person: Person, frequency: Digest): Promise<boolean> {
  if (!getsDigest(person)) return false
  await prisma.user.update({ where: { id: person.id }, data: { projectDigest: frequency } })
  return true
}

/**
 * Rule 69: claims, at `now`, the emails that are due: of whoever gets them (`withDigest`) and has
 * not set them to never, the email of the last Monday whose morning has passed by their clock
 * (`lastDigestDay`), of any week or the first of a month, where they have had none of it yet. It
 * lists what was listed from the end of their last one to `now`. Whoever had none in six weeks,
 * as whoever the loop sees for the first time, has had this Monday's: a row done as it is made,
 * which lists nothing and counts from that Monday's morning. A claim is one row, keyed by its person and
 * Monday, which a second process does not make again; one that fails is that person's, logged,
 * and made at the next run. How many emails it claimed. No signed-in person runs it.
 */
export async function claimDigests(now = new Date()): Promise<number> {
  const people = await prisma.user.findMany({
    where: withDigest(),
    select: {
      id: true,
      state: true,
      projectDigest: true,
      newsletterUnsubscribedAt: true,
      // Of the last six weeks alone, so that what the loop reads each minute does not grow.
      projectDigests: {
        where: { day: { gte: new Date(now.getTime() - SEEN) } },
        orderBy: { day: 'desc' },
        take: 1,
        select: { day: true, until: true },
      },
    },
  })
  // The Monday and its morning once per clock and frequency: a person's takes 0.2 ms (lib/days.ts).
  const mondays = new Map<string, { day: string; morning: Date }>()
  const mondayOf = (zone: string, monthly: boolean) => {
    const key = `${zone} ${monthly}`
    if (!mondays.has(key)) {
      const day = lastDigestDay(now, zone, monthly)
      mondays.set(key, { day, morning: momentIn(day, MORNING, zone) })
    }
    return mondays.get(key)!
  }
  let claimed = 0
  for (const person of people) {
    const frequency = frequencyOf(person)
    if (frequency === 'never') continue
    // Their ZIP code's state's clock, Eastern where that says nothing, as messaging's (M 15).
    const zone = person.state ? timeZoneOf(person.state) : 'America/New_York'
    const { day, morning } = mondayOf(zone, frequency === 'monthly')
    const [last] = person.projectDigests
    if (last && dayOfDate(last.day)! >= day) continue
    const row = last
      ? { since: last.until, until: now }
      : { since: morning, until: morning, doneAt: now, outcome: 'empty' as const }
    try {
      const { count } = await prisma.projectDigest.createMany({
        data: [{ userId: person.id, day: new Date(day), ...row }],
        skipDuplicates: true,
      })
      if (last) claimed += count
    } catch (error) {
      console.error('[digests] a claim failed', error)
    }
  }
  return claimed
}

/** A claimed email: whose it is, and its Monday. */
export type DigestKey = { userId: string; day: string }

/**
 * Rule 69: the emails to try at `now`, the oldest first, 100 at most: not done, not waiting
 * after a refusal, and not held by a try that is under way (`LEASE`). No signed-in person runs it.
 */
export async function dueDigests(now = new Date()): Promise<DigestKey[]> {
  const due = await prisma.projectDigest.findMany({
    where: {
      doneAt: null,
      nextAt: { lte: now },
      OR: [{ triedAt: null }, { triedAt: { lte: new Date(now.getTime() - LEASE) } }],
    },
    orderBy: [{ until: 'asc' }, { userId: 'asc' }],
    take: 100,
    select: { userId: true, day: true },
  })
  return due.map(({ userId, day }) => ({ userId, day: dayOfDate(day)! }))
}

/** A try of an email (`takeDigest`): the idempotency key it goes under, and what it lists. */
export type TakenDigest = { key: string; since: Date; until: Date }

/**
 * Rule 69: takes the email for a try at `now`, where it is due (`dueDigests`), so that no other
 * process tries it while this one does: under the key of its last try, or a new one where the
 * transport refused that. One claimed a day ago and not gone is given up. Null where it is not to
 * be tried. No signed-in person runs it.
 */
export async function takeDigest(
  { userId, day }: DigestKey,
  now = new Date(),
): Promise<TakenDigest | null> {
  const { count: givenUp } = await prisma.projectDigest.updateMany({
    where: {
      userId,
      day: new Date(day),
      doneAt: null,
      until: { lte: new Date(now.getTime() - GIVE_UP) },
    },
    data: { doneAt: now, outcome: 'given_up' },
  })
  if (givenUp > 0) return null
  const lease = new Date(now.getTime() - LEASE)
  const [taken] = await prisma.$queryRaw<{ attempt: number; since: Date; until: Date }[]>`
    UPDATE project_digests SET tried_at = ${now}, tries = tries + 1,
      attempt = CASE WHEN refused THEN attempt + 1 ELSE attempt END, refused = false
    WHERE user_id = ${userId} AND day = ${day}::date AND done_at IS NULL AND next_at <= ${now}
      AND (tried_at IS NULL OR tried_at <= ${lease})
    RETURNING attempt, since, until`
  return taken
    ? {
        key: `project-digest/${userId}/${day}/${taken.attempt}`,
        since: taken.since,
        until: taken.until,
      }
    : null
}

/**
 * Rule 69: the email is done at `now`: it went (`sent`), or it had nothing to list as it was to
 * leave (`empty`). No signed-in person runs it.
 */
export async function settleDigest(
  { userId, day }: DigestKey,
  outcome: 'sent' | 'empty',
  now = new Date(),
): Promise<void> {
  await prisma.projectDigest.updateMany({
    where: { userId, day: new Date(day), doneAt: null },
    data: { doneAt: now, outcome },
  })
}

/**
 * Rule 69: the transport refused the email: its try is over, and it is tried again, under a new
 * key, after a minute, then two, four and so on, an hour at most. No signed-in person runs it.
 */
export async function refuseDigest({ userId, day }: DigestKey, now = new Date()): Promise<void> {
  await prisma.$executeRaw`
    UPDATE project_digests SET refused = true, tried_at = NULL,
      next_at = ${now}::timestamptz + least(power(2, greatest(tries - 1, 0)), 60) * interval '1 minute'
    WHERE user_id = ${userId} AND day = ${day}::date AND done_at IS NULL`
}

/**
 * Rule 69: what the person's email lists as it leaves, of the projects listed between `since`
 * and `until` (`listNewProjects`): none may be left. Null for whoever gets it no more: out of the
 * hub, past its switch, or set to never since it was claimed.
 */
export async function readDigest(
  person: Person,
  since: Date,
  until: Date,
): Promise<ProjectCard[] | null> {
  if (!getsDigest(person) || frequencyOf(person) === 'never') return null
  return listNewProjects(person, since, until)
}
