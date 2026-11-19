import { randomBytes } from 'node:crypto'
import type { GroupKind, Prisma } from '@/generated/prisma/client'
import { dayOfDate, hubToday } from '@/lib/days'
import { isProject, isTeam } from '@/lib/kinds'
import { enterHub } from './hub'
import type { Person } from './people'
import { prisma } from './prisma'
import { isAdmin } from './rules'

// Direct links (the project ",create hub v2", Spec 8; rule 25): a link that lets into the
// hub whom a human has vetted already, the attendees of an event, say. An admin makes one,
// with the page it leads on to and its last day, sees who came in through it, and ends it.
// Whoever opens it signed in gets in with one click; whoever is not asks for a sign-in link
// that carries its invitation (data/sign-in-links.ts), so that only a proven address gets in.
// The link lets into the hub and nothing else: its page is joined there as by anyone.

/** Where a direct link leads on to once somebody is in: a project's or a team's page, or none. */
export type LinkPlace = { kind: GroupKind; slug: string } | null

const place = { kind: true, slug: true } satisfies Prisma.GroupSelect

/** The links that let people in: not ended, and their last day, a day of the hub's, not passed. */
const open = (today = hubToday()) =>
  ({ endedAt: null, lastDay: { gte: new Date(today) } }) satisfies Prisma.DirectLinkWhereInput

/**
 * For the link's page, before sign-in: the link with this secret, if it lets people in; null
 * for one that has ended and for one that never was, alike. It names nothing of the hub: the
 * page it leads to shows only to whoever is in.
 */
export async function findOpenLink(token: string): Promise<{ id: string } | null> {
  return prisma.directLink.findFirst({ where: { token, ...open() }, select: { id: true } })
}

/**
 * Lets a person in through the link `which`, if it lets people in: a trial member from now,
 * who came in through it, unless they are in the hub already. Returns where the link leads
 * on; null, changing nothing, for a link that has ended or never was.
 */
function enterBy(
  userId: string,
  which: Prisma.DirectLinkWhereInput,
): Promise<{ to: LinkPlace } | null> {
  return prisma.$transaction(async (tx) => {
    const link = await tx.directLink.findFirst({
      where: { ...which, ...open() },
      select: { id: true, group: { select: place } },
    })
    if (!link) return null
    await enterHub(tx, userId, ['signed_up', 'invited', 'applied'], link.id)
    return { to: link.group }
  })
}

/**
 * Rule 25: whoever opens a direct link signed in gets in with one click, "Join the volunteer
 * hub". Whoever is in the hub already is only told where the link leads.
 */
export function enterByLink(person: Person, token: string): Promise<{ to: LinkPlace } | null> {
  return enterBy(person.id, { token })
}

/**
 * Rule 25: the same for whoever has just signed in with a link that carries the invitation
 * (data/sign-in-links.ts, which has proven their address).
 */
export function enterByInvitation(
  userId: string,
  directLinkId: string,
): Promise<{ to: LinkPlace } | null> {
  return enterBy(userId, { id: directLinkId })
}

export type NewLink = {
  label: string
  /** The address of the project or team whose page it leads on to; null: Projects. */
  slug: string | null
  /** Its last day, YYYY-MM-DD. */
  lastDay: string
}

/**
 * Rule 25: an admin makes a direct link, with a secret of its own. A page that is no
 * project's or team's counts as none. Null, making nothing, for anybody else.
 */
export async function createLink(
  person: Person,
  { label, slug, lastDay }: NewLink,
): Promise<{ id: string } | null> {
  if (!isAdmin(person)) return null
  const group = slug
    ? await prisma.group.findUnique({ where: { slug }, select: { id: true, kind: true } })
    : null
  const leadsTo = group && (isProject(group.kind) || isTeam(group.kind)) ? group.id : null
  return prisma.directLink.create({
    data: {
      token: randomBytes(18).toString('base64url'),
      label,
      groupId: leadsTo,
      lastDay: new Date(lastDay),
      createdById: person.id,
    },
    select: { id: true },
  })
}

/**
 * Rule 25: every direct link, newest first, for admins: its secret (the admins copy the link
 * from here), the page it leads to, whether it still lets people in, and who came in through
 * it and is in the hub. Null for anybody else.
 */
export async function listLinks(person: Person) {
  if (!isAdmin(person)) return null
  const today = hubToday()
  const links = await prisma.directLink.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      token: true,
      label: true,
      lastDay: true,
      endedAt: true,
      createdAt: true,
      group: { select: { ...place, name: true } },
      people: { orderBy: { acceptedAt: 'asc' }, select: { id: true, name: true } },
    },
  })
  return links.map(({ lastDay, endedAt, ...link }) => {
    const day = dayOfDate(lastDay)!
    return {
      ...link,
      lastDay: day,
      state: endedAt ? 'ended' : day < today ? 'over' : 'open',
    } as const
  })
}

/**
 * Rule 25: an admin ends a direct link: it lets nobody in from now, and no sign-in link that
 * carries its invitation does. False, changing nothing, for anybody else and for one that has
 * ended.
 */
export async function endLink(person: Person, linkId: string): Promise<boolean> {
  if (!isAdmin(person)) return false
  const { count } = await prisma.directLink.updateMany({
    where: { id: linkId, endedAt: null },
    data: { endedAt: new Date() },
  })
  return count > 0
}
