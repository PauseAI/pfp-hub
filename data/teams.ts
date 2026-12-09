import type { Prisma } from '@/generated/prisma/client'
import { carriesDiscord, isLocal, TEAMS, type TeamKind, type TeamAccess } from '@/lib/kinds'
import { NEARBY_MILES } from '@/lib/links'
import { milesWithin, placeName, placeOfZip } from '@/lib/map'
import { pointOfTown } from '@/lib/places'
import { communityName } from '@/lib/teams'
import { nameTooLong } from '@/lib/text'
import { milesBetween, nearestZip, personMiles, placeOf } from '@/lib/zip'
import { CARRIES } from './discord'
import { countWaiting, HOLDS, roleOrder } from './groups'
import { createAtFreeAddress, startCircleProjects } from './manage'
import type { Person } from './people'
import { prisma } from './prisma'
import { byName, namesFor } from './profiles'
import {
  canManage,
  editsAsMember,
  IN_HUB,
  inHub,
  isAdmin,
  MANAGED,
  visibleTo,
  writesTo,
} from './rules'

// Teams (the project ",create hub v2", Spec 12, 14 and 15; P 17 to 19; rules 39 to 43 of
// data/rules.ts): what the tab Teams lists, a team's page, with its roles (rule 53), a role's
// page, creating a local community, and a community's application to become a local group.
// Joining, applying and leaving are data/memberships.ts, a team's projects data/projects.ts
// (`listTeamProjects`), and what Manage changes, a team's roles among it, data/manage.ts.

const ONLY_TEAMS = { kind: { in: [...TEAMS] } } satisfies Prisma.GroupWhereInput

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
  access: TeamAccess | null
  /**
   * How the person gets in, where they have no part in it: with one click (`join`: a local
   * group or a local circle), by application (`apply`: a national team), or as an admin
   * at once where others apply (`admin`: rule 17). Null otherwise, and for a hidden team, which
   * takes nobody (rule 14).
   */
  way: 'join' | 'apply' | 'admin' | null
  /** The applications that wait; null unless the person manages it. */
  waiting: number | null
}

/** Rule 41: what the person is in a team, from its lead and their own membership. */
function accessOf(person: Person, { leadId, memberships }: CardRow): TeamAccess | null {
  if (leadId === person.id) return 'lead'
  const own = memberships.at(0)
  if (!own || own.status === 'rejected') return null
  return own.status === 'pending' ? 'applied' : own.trial ? 'trial' : 'member'
}

/** Whether it is one of being in the team: its lead, a team member, a trial team member. */
const isIn = (access: TeamAccess | null) => access !== null && access !== 'applied'

function cardOf(person: Person, row: CardRow, waiting: Map<string, number>): TeamCard {
  const { id, name, slug, description, place, lead, hidden, zip } = row
  const access = accessOf(person, row)
  const takes = access === null && !hidden
  const way = !row.byApplication ? 'join' : person.isAdmin ? 'admin' : 'apply'
  return {
    ...{ id, name, slug, description, place, lead, hidden },
    // Of the kinds of a team alone, which the query asked for.
    kind: row.kind as TeamKind,
    size: row._count.memberships,
    miles: isLocal(row.kind) && person.zip && zip ? milesBetween(person.zip, zip) : null,
    access,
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
 * says whether they are in a local team, a community or a group, which orders Teams.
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
      .filter((card) => card.access !== null)
      .sort((a, b) => TEAMS.indexOf(a.kind) - TEAMS.indexOf(b.kind)),
    nearby: local.filter((card) => card.way !== null && far(card) <= NEARBY_MILES),
    local,
    national: cards.filter((card) => card.kind === 'national_team' && card.access === null),
    inLocal: local.some((card) => isIn(card.access)),
  }
}

/** A role as a team's page lists it (rule 53): its name, which opens its page. */
export type RoleName = { id: string; name: string }

export type TeamMember = {
  id: string
  name: string
  access: Exclude<TeamAccess, 'applied'>
  /** The roles they hold in the team, by name (rule 53). */
  roles: RoleName[]
  /** "Message" stands beside them (rule 62): the reader and they both have messaging. */
  messaging: boolean
}

export type TeamPage = TeamCard & {
  /** What its lead expects of applicants, and what its apply page asks (lib/applications.ts). */
  expectations: string
  questions: string
  /** Who is in it: its lead, then the team members, then the trial team members, each by name. */
  members: TeamMember[]
  /** Its roles that nobody holds, by name (rule 53). */
  openRoles: RoleName[]
  /** Its members' (rule 3); null for everybody else but whoever manages it. */
  resources: string | null
  /**
   * Its members' Discord channel (Spec 17); null for whoever is not in it, and where it carries
   * none: a team that has no Discord role from before (lib/kinds.ts, `carriesDiscord`).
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
   * For a member of a local community (rule 43): whether they may send its application to
   * become a local group (`open`), or it waits for the admins (`waiting`). Null otherwise.
   */
  becoming: 'open' | 'waiting' | null
}

/**
 * Rule 40: one team's page, for whoever is in the hub: its description, lead and size, who is
 * in it, each with the roles they hold, its roles that nobody holds (rule 53), and of what is
 * its members' what the person is one for. Null for anything else, and for a hidden team but
 * to whoever manages it.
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
  const { access } = card
  const inside = isIn(access)
  // Whoever is outside the hub (invited at the switch) shows as before v2: to the team's own
  // people alone (rules 6 and 40).
  const [rows, names] = await Promise.all([
    prisma.membership.findMany({
      where: { groupId: row.id, status: 'member', ...(inside || manages ? {} : { user: IN_HUB }) },
      select: {
        trial: true,
        user: { select: { id: true, name: true, standing: true, isAdmin: true, email: true } },
      },
    }),
    namesFor(person),
  ])
  // Rule 53: a role stands beside each of its holders who shows here; one that nobody holds
  // is open, and one whose holders are all outside the hub stands nowhere for whoever is not
  // of the team, as they do.
  const roles = await prisma.role.findMany({
    where: { groupId: row.id },
    orderBy: roleOrder,
    select: { id: true, name: true, holders: { where: HOLDS, select: { userId: true } } },
  })
  const named = (held: typeof roles) => held.map(({ id, name }): RoleName => ({ id, name }))
  const order = ['lead', 'member', 'trial']
  const members = rows
    .map(({ trial, user }): TeamMember => {
      const lead = user.id === row.leadId
      const held = roles.filter(({ holders }) => holders.some(({ userId }) => userId === user.id))
      return {
        id: user.id,
        name: names(user),
        access: lead ? 'lead' : trial ? 'trial' : 'member',
        roles: named(held),
        messaging: writesTo(person, user),
      }
    })
    .sort((a, b) => order.indexOf(a.access) - order.indexOf(b.access) || byName(a, b))
  return {
    ...card,
    expectations,
    questions,
    members,
    openRoles: named(roles.filter(({ holders }) => holders.length === 0)),
    resources: inside || manages ? resources : null,
    discord: inside && carries ? { channelId: discordChannelId } : null,
    canManage: manages,
    canEdit: manages || editsAsMember(person, row, row.memberships[0]?.status ?? null),
    leave: !inside ? null : access === 'lead' ? 'lead' : 'member',
    becoming:
      row.kind !== 'local_community' || !inside ? null : requests.length > 0 ? 'waiting' : 'open',
  }
}

/** Somebody in the hub near a local circle and not in it (rule 69), as a row of the map says them. */
export type NearbyPerson = {
  id: string
  name: string
  /** "Asheville, NC". */
  town: string | null
  /** From the circle's town area's centre, in steps of 5 (`personMiles` of lib/zip.ts). */
  miles: number
  /** Whether "Message" stands beside them (rule 57). */
  messaging: boolean
}

/**
 * Rule 69: who else is in the hub with a ZIP code on the map within `NEARBY_MILES` of a local
 * circle's town area's centre, as the map measures it (rule 54: `milesWithin`, from where
 * data/map.ts places the circle), and is not in it, nearest first, then by name. Empty for
 * whoever is not in the hub, for a team they may not see, for a local group or a national
 * team, and for a circle without a place.
 */
export async function listNearby(person: Person, slug: string): Promise<NearbyPerson[]> {
  if (!inHub(person)) return []
  const circle = await prisma.group.findFirst({
    where: { slug, kind: 'local_community', AND: [visibleTo(person)] },
    select: { id: true, zip: true },
  })
  const area = circle?.zip ? placeOfZip(circle.zip) : null
  if (!circle || !area) return []
  const [people, names] = await Promise.all([
    prisma.user.findMany({
      where: {
        ...IN_HUB,
        id: { not: person.id },
        zip: { not: null },
        memberships: { none: { groupId: circle.id, status: 'member' } },
      },
      select: {
        id: true,
        name: true,
        zip: true,
        state: true,
        standing: true,
        isAdmin: true,
        email: true,
      },
    }),
    namesFor(person),
  ])
  return people
    .flatMap((one): NearbyPerson[] => {
      if (milesWithin(one.zip!, area) === null) return []
      const miles = personMiles([area.lat, area.lon], one.zip)!
      const messaging = writesTo(person, one)
      return [{ id: one.id, name: names(one), town: placeOf(one), miles, messaging }]
    })
    .sort((a, b) => a.miles - b.miles || byName(a, b))
}

/** A role's page (rule 53). */
export type RolePage = RoleName & {
  /** What it is, whom it reports to, and all else of it: markdown. */
  description: string
  team: Pick<TeamCard, 'kind' | 'name' | 'slug'>
  /** Who holds it, by name: of its holders, those who show on the team's page (rule 40). */
  holders: { id: string; name: string }[]
  /** Nobody holds it. */
  open: boolean
  /** Whether the person manages its team, and so changes it (Edit). */
  canManage: boolean
}

/**
 * Rule 53: a role's page, for whoever reads its team's page (rule 40): its name, its text and
 * who holds it, of whom those outside the hub show to the team's own people alone, as among its
 * members. Null for anything else: a role of another team than the one at `slug`, and a hidden
 * team's but to whoever manages it.
 */
export async function getRole(
  person: Person,
  slug: string,
  roleId: string,
): Promise<RolePage | null> {
  if (!inHub(person)) return null
  const role = await prisma.role.findFirst({
    where: { id: roleId, group: { slug, ...ONLY_TEAMS, AND: [visibleTo(person)] } },
    select: {
      id: true,
      name: true,
      description: true,
      group: { select: cardFields(person) },
      holders: {
        where: HOLDS,
        select: {
          membership: { select: { user: { select: { id: true, name: true, standing: true } } } },
        },
      },
    },
  })
  if (!role) return null
  const { group, holders, ...page } = role
  const manages = canManage(person, group)
  const own = manages || isIn(accessOf(person, group))
  const named = await namesFor(person)
  return {
    ...page,
    // Of the kinds of a team alone, which the query asked for.
    team: { kind: group.kind as TeamKind, name: group.name, slug: group.slug },
    holders: holders
      .map(({ membership }) => membership.user)
      .filter((user) => own || inHub(user))
      .map((user) => ({ id: user.id, name: named(user) }))
      .sort(byName),
    open: holders.length === 0,
    canManage: manages,
  }
}

/** A team the bar below the top bar offers (rule 52), with the way in its page offers. */
export type Invitation = Pick<TeamCard, 'kind' | 'name' | 'slug'> & {
  way: NonNullable<TeamCard['way']>
}

/**
 * Rule 52: the team whose invite link the person opened (lib/group-invite.ts), as the bar below
 * the top bar offers it: one whose page offers them a way in (`way`: they have no part in it,
 * and it is not hidden), with that way, so that the link grants nothing its page does not. Null
 * for anything else, and for whoever is not in the hub.
 */
export async function invitedTo(person: Person, slug: string): Promise<Invitation | null> {
  if (!inHub(person)) return null
  const row = await prisma.group.findFirst({
    where: { slug, ...ONLY_TEAMS, AND: [visibleTo(person)] },
    select: cardFields(person),
  })
  const card = row && cardOf(person, row, new Map())
  return card?.way ? { kind: card.kind, name: card.name, slug: card.slug, way: card.way } : null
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
 * Rule 42: whoever is in the hub creates a local community (P 17.1, 18), also while in a local
 * team (since 2026-12-08, Simon; before, whoever was in one created no second):
 * "<town> circle" (since 2026-12-01; "<town> for a Pause" is a local group's), at the address
 * its town gives, joined with one click. It stands in its town, "<town>, <state>", the state
 * as they picked it or else theirs, at the ZIP code nearest
 * the town's point (lib/places.ts, `pointOfTown`; since 2026-11-29), and at their own ZIP code
 * where the Census has no place of that name in that state, a borough say (Spec 14.8; before
 * 2026-11-29 always at theirs). They are its creator and a member, and of the projects it
 * gets of the templates admins picked for new ones (`startCircleProjects`, rule 67). One of the
 * same name by the same person within the last minute is the same form sent twice: that one is
 * returned, as not `created`. Null, creating nothing, for whoever is not in the hub, and for a
 * town whose name would be longer than a name may be (`NAME_MAX` of lib/text.ts). The
 * action then tells every admin of a new one (Spec 19); it gets no Discord role or channel
 * (Spec 17.3).
 */
export async function createCommunity(
  person: Person,
  { town, state: picked, description }: NewCommunity,
): Promise<(NewGroup & { created: boolean }) | null> {
  if (!inHub(person)) return null
  const name = communityName(town)
  if (nameTooLong(name)) return null
  const twin = await prisma.group.findFirst({
    where: { creatorId: person.id, name, createdAt: { gte: new Date(Date.now() - 60_000) } },
    select: NEW_GROUP,
  })
  if (twin) return { ...twin, created: false }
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
  await startCircleProjects(created.id, person.id)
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

/** The email of a local group established near a member (rule 64): of the group, and to whom. */
export type NearbyEmails = {
  group: NewGroup
  /** Its town, as its page says it, or its town area's. */
  town: string
  to: { id: string; email: string; miles: number }[]
}

/**
 * Rule 64: claims, once ever, the email that a local group is established, to whoever is in
 * the hub with a ZIP code on the map within `NEARBY_MILES` of its town area's centre (the
 * map's near; since 2026-12-08, before which it reached 40 miles of the map's 50), measured as
 * the map does (`milesWithin` of lib/map.ts), but those in it and those who turned it off
 * (`localGroupEmails`). The action that made it established (rules 11, 43, 48: an accepted
 * application, "Make … lead", a group added with its lead) calls it right after, and sends
 * them after its response. Null, claiming nothing, for anybody but an admin, for anything but
 * a local group, for a hidden one, and for one that was claimed before (so the groups
 * established before 2026-11-30, which the migration `nearby_emails` marked): it emails
 * nobody, then or later.
 */
export async function claimNearbyEmails(
  person: Person,
  groupId: string,
): Promise<NearbyEmails | null> {
  if (!isAdmin(person)) return null
  const { count } = await prisma.group.updateMany({
    where: { id: groupId, kind: 'local_group', hidden: false, nearbyEmailed: false },
    data: { nearbyEmailed: true },
  })
  if (count === 0) return null
  const { zip, ...group } = await prisma.group.findUniqueOrThrow({
    where: { id: groupId },
    select: { ...NEW_GROUP, zip: true },
  })
  const area = zip ? placeOfZip(zip) : null
  if (!area) return { group, town: group.place, to: [] }
  const people = await prisma.user.findMany({
    where: {
      ...IN_HUB,
      zip: { not: null },
      localGroupEmails: true,
      memberships: { none: { groupId, status: 'member' } },
    },
    select: { id: true, email: true, zip: true },
  })
  const to = people.flatMap(({ id, email, zip }) => {
    const miles = zip ? milesWithin(zip, area, NEARBY_MILES) : null
    return miles === null ? [] : [{ id, email, miles }]
  })
  return { group, town: group.place || placeName(area), to }
}

/**
 * Rule 64: whether the person is emailed of a local group established near them, for the
 * page that such an email's link opens; null for whoever is not in the hub.
 */
export function localGroupEmailsOf(person: Person): boolean | null {
  return inHub(person) ? person.localGroupEmails : null
}

/**
 * Rule 64: sets whether the person is emailed of a local group established near them, as
 * the page that such an email's link opens, and its one click, do for them. False, changing
 * nothing, for whoever is not in the hub.
 */
export async function setLocalGroupEmails(person: Person, on: boolean): Promise<boolean> {
  if (!inHub(person)) return false
  await prisma.user.update({ where: { id: person.id }, data: { localGroupEmails: on } })
  return true
}
