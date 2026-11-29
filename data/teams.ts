import type { Prisma } from '@/generated/prisma/client'
import { carriesDiscord, isLocal, TEAMS, type TeamKind, type TeamRole } from '@/lib/kinds'
import { NEARBY_MILES } from '@/lib/links'
import { pointOfTown } from '@/lib/places'
import { communityName } from '@/lib/teams'
import { milesBetween, nearestZip } from '@/lib/zip'
import { CARRIES } from './discord'
import { countWaiting } from './groups'
import { createAtFreeAddress } from './manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { canManage, editsAsMember, IN_HUB, inHub, MANAGED, visibleTo } from './rules'

// Teams (the project ",create hub v2", Spec 12, 14 and 15; P 17 to 19; rules 39 to 43 of
// data/rules.ts): what the tab Teams lists, a team's page, creating a local community, and a
// community's application to become a local group. Joining, applying and leaving are
// data/memberships.ts, a team's projects data/projects.ts (`listTeamProjects`), and what
// Manage changes data/manage.ts.

const ONLY_TEAMS = { kind: { in: [...TEAMS] } } satisfies Prisma.GroupWhereInput
const LOCAL = { kind: { in: TEAMS.filter(isLocal) } } satisfies Prisma.GroupWhereInput

// Rule 40: what a card says of a team, to anyone in the hub, with the person's own part in it.
const cardFields = (person: Person) =>
  ({
    // Its kind, and who manages it (rule 39).
    ...MANAGED,
    id: true,
    name: true,
    slug: true,
    /** Its first paragraph is the line on a national team's card. */
    description: true,
    /** A local team's town, and where its miles are counted from. */
    place: true,
    zip: true,
    byApplication: true,
    hidden: true,
    lead: { select: { id: true, name: true } },
    _count: { select: { memberships: { where: { status: 'member' } } } },
    memberships: { where: { userId: person.id }, select: { status: true, trial: true } },
  }) satisfies Prisma.GroupSelect

type CardRow = Prisma.GroupGetPayload<{ select: ReturnType<typeof cardFields> }>

export type TeamCard = Pick<
  CardRow,
  'id' | 'name' | 'slug' | 'description' | 'place' | 'lead' | 'hidden'
> & {
  kind: TeamKind
  /** How many are in it. */
  size: number
  /** Miles from where the person lives to a local team; null for a national one, or without a ZIP code. */
  miles: number | null
  /** What the person is in it (rule 41); null: nothing, also after a rejection. */
  role: TeamRole | null
  /**
   * How the person gets in, where they have no part in it: with one click (`join`: a local
   * group, forming or established), by application (`apply`: a national team), or as an admin
   * at once where others apply (`admin`: rule 17). Null otherwise, and for a hidden team, which
   * takes nobody (rule 14).
   */
  way: 'join' | 'apply' | 'admin' | null
  /** The applications that wait; null unless the person manages it. */
  waiting: number | null
}

/** Rule 41: what the person is in a team, from its lead and their own membership. */
function roleOf(person: Person, { leadId, memberships }: CardRow): TeamRole | null {
  if (leadId === person.id) return 'lead'
  const own = memberships.at(0)
  if (!own || own.status === 'rejected') return null
  return own.status === 'pending' ? 'applied' : own.trial ? 'trial' : 'member'
}

/** Whether a role is one of being in the team: its lead, a team member, a trial team member. */
const isIn = (role: TeamRole | null) => role !== null && role !== 'applied'

function cardOf(person: Person, row: CardRow, waiting: Map<string, number>): TeamCard {
  const { id, name, slug, description, place, lead, hidden, zip } = row
  const role = roleOf(person, row)
  const takes = role === null && !hidden
  const way = !row.byApplication ? 'join' : person.isAdmin ? 'admin' : 'apply'
  return {
    ...{ id, name, slug, description, place, lead, hidden },
    // Of the kinds of a team alone, which the query asked for.
    kind: row.kind as TeamKind,
    size: row._count.memberships,
    miles: isLocal(row.kind) && person.zip && zip ? milesBetween(person.zip, zip) : null,
    role,
    way: takes ? way : null,
    waiting: canManage(person, row) ? (waiting.get(id) ?? 0) : null,
  }
}

/**
 * What the pages of the tab Teams list (P 18; rule 40): `yours`, the teams the person is in,
 * leads or waits on, local ones first; `nearby`, the local teams within `NEARBY_MILES` that
 * they can get into, nearest first (none they have a part in, and no hidden one, which takes
 * nobody); `local`, every local team, nearest first; `national`, the national teams they have
 * no part in, by name. No team stands in two of `yours`, `nearby` and `national`. `inLocal`
 * says whether they are in a local team, a community or a group: whoever is creates no second
 * community (rule 42).
 */
export type TeamLists = Record<'yours' | 'nearby' | 'local' | 'national', TeamCard[]> & {
  inLocal: boolean
}

export async function listTeams(person: Person): Promise<TeamLists> {
  if (!inHub(person)) return { yours: [], nearby: [], local: [], national: [], inLocal: false }
  const rows = await prisma.group.findMany({
    where: { ...ONLY_TEAMS, AND: [visibleTo(person)] },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: cardFields(person),
  })
  const waiting = await countWaiting(
    rows.filter((row) => canManage(person, row)).map(({ id }) => id),
  )
  const cards = rows.map((row) => cardOf(person, row, waiting))
  const far = (card: TeamCard) => card.miles ?? Infinity
  const local = cards.filter((card) => isLocal(card.kind)).sort((a, b) => far(a) - far(b))
  return {
    yours: cards
      .filter((card) => card.role !== null)
      .sort((a, b) => TEAMS.indexOf(a.kind) - TEAMS.indexOf(b.kind)),
    nearby: local.filter((card) => card.way !== null && far(card) <= NEARBY_MILES),
    local,
    national: cards.filter((card) => card.kind === 'national_team' && card.role === null),
    inLocal: local.some((card) => isIn(card.role)),
  }
}

export type TeamMember = { id: string; name: string; role: Exclude<TeamRole, 'applied'> }

export type TeamPage = TeamCard & {
  /** What its lead expects of applicants, and what its apply page asks (lib/applications.ts). */
  expectations: string
  questions: string
  /** Who is in it: its lead, then the team members, then the trial team members, each by name. */
  members: TeamMember[]
  /** Its members' (rule 3); null for everybody else but whoever manages it. */
  resources: string | null
  /**
   * Its members' Discord channel (Spec 17); null for whoever is not in it, and where it carries
   * none: a local group that has no role from before 2026-11-24.
   */
  discord: { channelId: string | null } | null
  canManage: boolean
  /**
   * Whether its Manage opens for them: they manage it, or it is a local community they are a
   * member of, whose description and resources each member edits there (rule 39).
   */
  canEdit: boolean
  /** Whether Leave is theirs (rule 21): `lead` for its lead, who hands it over first. */
  leave: 'member' | 'lead' | null
  /**
   * Whether "Invite people" is theirs, with the group's invite link (rule 52): they are in a
   * local group, forming or established, that is not hidden.
   */
  invites: boolean
  /**
   * For a member of a local community (rule 43): whether they may send its application to
   * become a local group (`open`), or it waits for the admins (`waiting`). Null otherwise.
   */
  becoming: 'open' | 'waiting' | null
}

/**
 * Rule 40: one team's page, for whoever is in the hub: its description, lead and size, who is
 * in it, and of what is its members' what the person is one for. Null for anything else, and
 * for a hidden team but to whoever manages it.
 */
export async function getTeam(person: Person, slug: string): Promise<TeamPage | null> {
  if (!inHub(person)) return null
  const row = await prisma.group.findFirst({
    where: { slug, ...ONLY_TEAMS, AND: [visibleTo(person)] },
    select: {
      ...cardFields(person),
      expectations: true,
      questions: true,
      resources: true,
      discordChannelId: true,
      ...CARRIES,
      requests: { where: { kind: 'local_group', status: 'pending' }, select: { id: true } },
    },
  })
  if (!row) return null
  const { expectations, questions, resources, discordChannelId, requests, ...rest } = row
  const { listed, teamId, enrolls, template, discordRoleId, ...cardRow } = rest
  const carries = carriesDiscord({
    kind: row.kind,
    listed,
    teamId,
    enrolls,
    template,
    discordRoleId,
  })
  const manages = canManage(person, row)
  const card = cardOf(person, cardRow, manages ? await countWaiting([row.id]) : new Map())
  const { role } = card
  const inside = isIn(role)
  // Whoever is outside the hub (invited at the switch) shows as before v2: to the team's own
  // people alone (rules 6 and 40).
  const rows = await prisma.membership.findMany({
    where: { groupId: row.id, status: 'member', ...(inside || manages ? {} : { user: IN_HUB }) },
    orderBy: [{ user: { name: 'asc' } }, { userId: 'asc' }],
    select: { trial: true, user: { select: { id: true, name: true } } },
  })
  const order = ['lead', 'member', 'trial']
  const members = rows
    .map(({ trial, user }): TeamMember => {
      const lead = user.id === row.leadId
      return { ...user, role: lead ? 'lead' : trial ? 'trial' : 'member' }
    })
    .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role))
  return {
    ...card,
    expectations,
    questions,
    members,
    resources: inside || manages ? resources : null,
    discord: inside && carries ? { channelId: discordChannelId } : null,
    canManage: manages,
    canEdit: manages || editsAsMember(person, row, row.memberships[0]?.status ?? null),
    leave: !inside ? null : role === 'lead' ? 'lead' : 'member',
    invites: inside && isLocal(row.kind) && !row.hidden,
    becoming:
      row.kind !== 'local_community' || !inside ? null : requests.length > 0 ? 'waiting' : 'open',
  }
}

/**
 * Rule 52: the local group whose invite link the person opened (lib/group-invite.ts), as the
 * bar below the top bar offers it: one that is joined with one click (rule 7: a local group,
 * forming or established, that is not hidden), which they are neither in nor lead. Null for
 * anything else, and for whoever is not in the hub.
 */
export async function invitedTo(
  person: Person,
  slug: string,
): Promise<{ kind: TeamKind; name: string; slug: string } | null> {
  if (!inHub(person)) return null
  const group = await prisma.group.findFirst({
    where: {
      slug,
      ...LOCAL,
      byApplication: false,
      hidden: false,
      memberships: { none: { userId: person.id, status: 'member' } },
      OR: [{ leadId: null }, { leadId: { not: person.id } }],
      AND: [visibleTo(person)],
    },
    select: { kind: true, name: true, slug: true },
  })
  // Of the kinds of a local team alone, which the query asked for.
  return group && { ...group, kind: group.kind as TeamKind }
}

/**
 * Rule 12: the local communities the person is a member of, by name, none that is hidden:
 * what their application to lead a local group may name (Spec 15). None for whoever is not in
 * the hub.
 */
export async function listOwnCommunities(person: Person): Promise<{ id: string; name: string }[]> {
  if (!inHub(person)) return []
  return prisma.group.findMany({
    where: {
      kind: 'local_community',
      hidden: false,
      memberships: { some: { userId: person.id, status: 'member' } },
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true },
  })
}

/** A new local community's town, its state (none: its creator's), and its description. */
export type NewCommunity = { town: string; state?: string | null; description: string }

/** What the email on a new local group says of it (lib/hub.ts), and where its page is. */
const NEW_GROUP = {
  id: true,
  kind: true,
  slug: true,
  name: true,
  place: true,
} satisfies Prisma.GroupSelect
export type NewGroup = Prisma.GroupGetPayload<{ select: typeof NEW_GROUP }>

/**
 * Rule 42: whoever is in the hub and in no local team creates a local community (P 17.1, 18):
 * "<town> for a Pause", at the address its town gives, joined with one click. It stands in its
 * town, "<town>, <state>", the state as they picked it or else theirs, at the ZIP code nearest
 * the town's point (lib/places.ts, `pointOfTown`; since 2026-11-29), and at their own ZIP code
 * where the Census has no place of that name in that state, a borough say (Spec 14.8; before
 * 2026-11-29 always at theirs). They are its creator and a member. One of the same name by the
 * same person within the last minute is the same form sent twice: that one is returned, as not
 * `created`. Null, creating nothing, for whoever is not in the hub or is in a local team. The
 * action then tells every admin of a new one (Spec 19); it gets no Discord role or channel
 * (Spec 17.3).
 */
export async function createCommunity(
  person: Person,
  { town, state: picked, description }: NewCommunity,
): Promise<(NewGroup & { created: boolean }) | null> {
  if (!inHub(person)) return null
  const name = communityName(town)
  const twin = await prisma.group.findFirst({
    where: { creatorId: person.id, name, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: NEW_GROUP,
  })
  if (twin) return { ...twin, created: false }
  const settled = await prisma.group.count({
    where: {
      ...LOCAL,
      OR: [
        { leadId: person.id },
        { memberships: { some: { userId: person.id, status: 'member' } } },
      ],
    },
  })
  if (settled > 0) return null
  const state = picked ?? person.state
  const point = state ? pointOfTown(town, state) : null
  const zip = (point && state && nearestZip(point, state)) ?? person.zip
  const created = await createAtFreeAddress('local_community', town, (slug) =>
    prisma.group.create({
      data: {
        kind: 'local_community',
        name,
        slug,
        byApplication: false,
        description,
        place: state ? `${town}, ${state}` : town,
        zip,
        creatorId: person.id,
        memberships: { create: { userId: person.id, status: 'member' } },
      },
      select: NEW_GROUP,
    }),
  )
  return { ...created, created: true }
}

/**
 * Rule 43: a member of a local community asks that it become a local group, naming who would
 * lead it, one of its members who is in the hub, and what it has done so far (P 19; Spec 15).
 * The request waits for the admins, in the row of an earlier one that was refused. False,
 * changing nothing, for anybody else, for a lead who is no member of it, for anything but a
 * local community, and while a request waits.
 */
export async function requestLocalGroup(
  person: Person,
  slug: string,
  leadId: string,
  text: string,
): Promise<boolean> {
  if (!inHub(person)) return false
  const member = (userId: string) =>
    ({
      memberships: { some: { userId, status: 'member', user: IN_HUB } },
    }) satisfies Prisma.GroupWhereInput
  const community = await prisma.group.findFirst({
    where: {
      slug,
      kind: 'local_community',
      hidden: false,
      AND: [member(person.id), member(leadId)],
    },
    select: { id: true },
  })
  if (!community) return false
  const sent = { senderId: person.id, leadId, text }
  const created = await prisma.request.createMany({
    data: [{ kind: 'local_group', groupId: community.id, ...sent }],
    skipDuplicates: true,
  })
  if (created.count > 0) return true
  const again = await prisma.request.updateMany({
    where: { kind: 'local_group', groupId: community.id, status: 'rejected' },
    data: { ...sent, status: 'pending', createdAt: new Date(), decidedAt: null, decidedById: null },
  })
  return again.count > 0
}
