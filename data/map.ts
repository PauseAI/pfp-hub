import { hubToday } from '@/lib/days'
import { eventStartLabels, lineOf } from '@/lib/format'
import { NEARBY_MILES } from '@/lib/links'
import { listEvents, type LumaEvent } from '@/lib/luma'
import {
  districtName,
  districtOfZip,
  districtsOf,
  DISTRICTS,
  isState,
  mapPath,
  milesWithin,
  placeById,
  placeName,
  placeOfZip,
  PLACES,
  placesWithin,
  residentsOf,
  ringOf,
  spotAt,
  spotOfZip,
  STATES,
  timeZoneOf,
  US_VIEW,
  viewOf,
  zipOfVenue,
  type Ring,
  type Selection,
  type Spot,
  type ViewBox,
} from '@/lib/map'
import { milesApart, personMiles, placeOf, stateOfZip } from '@/lib/zip'
import type { Person } from './people'
import { prisma } from './prisma'
import { listPeople, type PersonRow } from './profiles'
import { IN_HUB, inHub, isAdmin } from './rules'
import { listTeams, type TeamCard } from './teams'

// The map (the vault's task "add a events and groups map", Spec; rule 54 of data/rules.ts):
// one function, `getMap`, gives the page everything it shows a viewer of a selection: the
// members of every state, district and town area, the local groups and the events as marks,
// and the panel's lists. The shapes it draws them on are lib/map.ts's, which are nobody's
// secret. Who is where it says of whoever is in the hub alone (rule 6: `listPeople`), which
// local groups there are as Teams does (rule 40: `listTeams`). Of the same events,
// `nextOnlineEvent` gives Projects the line below its title.

/** The clock an online event's hour is told by, and one's whose venue is off the map. */
const EASTERN = 'America/New_York'

/**
 * Rule 54 (Spec, Terms, 1 and 2): how many members, who are in the hub, and how many more are
 * on the newsletter: whoever else has a ZIP code in a state or DC, has confirmed their email
 * address and has not unsubscribed from it (since 2026-11-30; before, `signedUp`, which counted
 * the members too), which an admin alone gets (since 2026-12-01). Numbers, never who. An area
 * but the US counts by such a ZIP code.
 */
export type Counts = { members: number; newsletter?: number }

/** The numbers as counted, before rule 54 gives them to the viewer (`getMap`'s `given`). */
type Counted = Required<Counts>

/**
 * An area's numbers: also how many local groups it has, of those the viewer may see; not its
 * local circles, which its list shows beside them (since 2026-12-01: before, a forming
 * local group counted as one).
 */
export type AreaCounts = Counts & { groups: number }

/**
 * A state or a district in a list, and as the map shades and labels it: with its own view, and
 * its `share`, its members per million residents (lib/map.ts, `residentsOf`).
 */
export type AreaRow = AreaCounts & { code: string; name: string; path: string; share: number }

/**
 * A town area's dot: where it is, and how many members it stands for. Only where there is one:
 * who merely signed up is on no map, and counted per no town (rule 54).
 */
export type Dot = {
  id: string
  name: string
  state: string
  x: number
  y: number
  path: string
  members: number
}

/**
 * A local group or circle, as Teams' card has it (`TeamCard`: which it is by
 * `kind`, its town in `place`, its `size`, what the viewer is in it (`access`) and their `way` in, which
 * `JoinTeam` of components/team-card.tsx takes), on the map: at the centre of its town's area
 * (Spec, Access and privacy, 5), never at its ZIP code. `miles` are from there too: to the
 * viewer's own ZIP code in an area's lists and on its card, to the point in a point's lists.
 */
export type MapGroup = TeamCard & {
  /** The first line of its description. */
  line: string
  /** Its town area's state: Alaska and Hawaii are insets of the map. */
  state: string
  x: number
  y: number
  /** Its own view: /map/groups/<slug>. */
  path: string
}

/**
 * One of our upcoming events (lib/luma.ts). In person, it has a venue and a place on the map;
 * online, neither, and no view of its own: it is listed for the whole US alone. So is one in
 * person whose venue is off the map (abroad, or in a territory): with its venue, without a
 * place.
 */
export type MapEvent = {
  id: string
  title: string
  /** "Sat, Dec 5" and "12:00 PM EST", by the clock at its venue; online and off the map, in Eastern time. */
  day: string
  time: string
  /** Its page at Luma: "RSVP on Luma". */
  url: string
  online: boolean
  /** As Luma words it, "Union Square Park, 201 Park Ave S, New York, NY 10003"; else its town. */
  venue: string | null
  /** The state it is in; null online and off the map. */
  state: string | null
  x: number | null
  y: number | null
  /** As a group's: from the viewer's own ZIP code, or from the point. Null online and off the map. */
  miles: number | null
  /** Its own view, /map/events/<id>; none online or off the map. */
  path: string | null
}

/**
 * A member, as a compact row that opens their profile (rule 6): never their ZIP code. `miles`
 * are in steps of 5, from the viewer's own ZIP code as from any other point (Spec, Access and
 * privacy, 4: `personMiles` of lib/zip.ts); null where the viewer has no ZIP code on the map,
 * or they have none (who stand last in the US's list, but the viewer, who stands first, and in
 * no other); 0 for the viewer from their own ZIP code, which the page does not say. `interests`
 * and `hours` are what the page's two filters ask (lib/people-filter.ts). `you`: the viewer
 * themself.
 */
export type MapPerson = Pick<
  PersonRow,
  'id' | 'name' | 'standing' | 'isAdmin' | 'leads' | 'interests' | 'hours' | 'messaging'
> & {
  /** "Asheville, NC". */
  town: string | null
  miles: number | null
  you: boolean
}

/**
 * The panel of an area (Spec, The panel): its numbers, its local groups and its members, both
 * nearest the viewer first (the US's members without a ZIP code on the map last), its events
 * soonest first (for the US the online ones too), and the
 * areas below it by members: the states of the US, the districts of a state, none of a
 * district. `towns` are a state's town areas with a member, by members: a phone's way to its
 * dots; none of the US, whose states say it, nor of a district, which a town area is no part
 * of.
 */
export type AreaPanel = {
  kind: 'area'
  name: string
  counts: AreaCounts
  groups: MapGroup[]
  events: MapEvent[]
  people: MapPerson[]
  below: { title: 'States' | 'Districts'; rows: AreaRow[] } | null
  towns: Dot[] | null
}

/**
 * The panel of a point (Spec, The panel): what it is (`of`, and the group or the event itself
 * for their card, with their miles from the viewer's own ZIP code), the numbers within 50 miles
 * of it (Spec, Terms, 6: whoever's ZIP code's centre lies there), the other local groups within
 * 50 miles nearest first, the other events within 50 miles soonest first, or where there is
 * none the nearest one (`nearestEvent`), the members within 50 miles, nearest the point first
 * (`near.members` of them), and `towns`, the town areas with a member whose centre lies within
 * 50 miles, by members: the dots in the ring.
 */
export type PointPanel = {
  kind: 'point'
  of: 'you' | 'place' | 'group' | 'event'
  /** The town, "Asheville, NC" (the viewer's own too); a group's name; an event's title. */
  name: string
  group: MapGroup | null
  event: MapEvent | null
  spot: Spot
  ring: Ring
  near: Counts
  groups: MapGroup[]
  events: MapEvent[]
  nearestEvent: MapEvent | null
  people: MapPerson[]
  towns: Dot[]
}

export type MapData = {
  selection: Selection
  /** What the map zooms to (Spec, The views). */
  view: ViewBox
  /** The areas above the selection, the US first: each a link. None for the US itself. */
  crumbs: { name: string; path: string }[]
  us: AreaCounts
  /** Every state, by its name: its numbers, for its shape of lib/map.ts (`STATES`). */
  states: AreaRow[]
  /** The state whose districts the map draws: a state's view, a district's, a point's own state. */
  state: string | null
  /** That state's districts, in their order: their numbers, for their shapes (`districtsOf`). */
  districts: AreaRow[] | null
  /** Every town area with a member. */
  dots: Dot[]
  /** The most members of any town area: what `dotRadius` sizes the dots by. */
  largest: number
  /** Every local group of the map, as a mark. */
  groups: MapGroup[]
  /** Every upcoming event in person, soonest first, as a mark with its day. */
  events: MapEvent[]
  /**
   * The viewer's own place on the map, for them alone (Spec, The map, 3): the town area they
   * are counted in (`place`: its dot is theirs, and says "You"), their town as their profile
   * says it, and their own view, around their ZIP code, which that dot opens. Nothing stands
   * at the ZIP code itself. Null without a ZIP code on the map. Never their district: a ZIP
   * code cannot know (Spec, Terms, 4).
   */
  you: { town: string | null; place: string; path: string } | null
  /**
   * Whether the page asks them for a ZIP code: they have none, or one of no region the Census
   * knows. Not of whoever has one that is on no map (a territory's): they have told us.
   */
  needsZip: boolean
  /** Whether "Start a local circle" is theirs: whoever is in a local team creates none (rule 42). */
  canCreate: boolean
  panel: AreaPanel | PointPanel
}

type Tally = Map<string, Counted>

const NONE: Counted = { members: 0, newsletter: 0 }

const plus = (counts: Counted, count: number, member: boolean): Counted => ({
  members: counts.members + (member ? count : 0),
  newsletter: counts.newsletter + (member ? 0 : count),
})

function add(tally: Tally, key: string, count: number, member: boolean): void {
  tally.set(key, plus(tally.get(key) ?? NONE, count, member))
}

/**
 * Rule 54: how many members there are, in all and per state, district and town area, and how
 * many more are on the newsletter, in all and per state and district. Counted is whoever is in
 * the hub, and whoever else has a ZIP code on the map, has confirmed their email address (Spec,
 * Terms, 2: the website's form takes anybody's address, so an unconfirmed one counts for
 * nothing) and has not unsubscribed from the newsletter. A
 * member without a ZIP code on the map counts in the US's numbers alone (Spec, Terms, 1), so
 * that the US's are the states' and theirs. `zips` are the numbers per ZIP code, for what is
 * within 50 miles of a point (`countsNear`): they stay in here.
 */
async function countPeople() {
  const rows = await prisma.user.groupBy({
    by: ['zip', 'standing'],
    where: {
      OR: [IN_HUB, { zip: { not: null }, emailVerified: true, newsletterUnsubscribedAt: null }],
    },
    _count: { _all: true },
  })
  const [states, districts, zips]: Tally[] = [new Map(), new Map(), new Map()]
  const towns = new Map<string, number>()
  let us = NONE
  for (const { zip, standing, _count } of rows) {
    const [count, member] = [_count._all, inHub({ standing })]
    const [place, state] = zip ? [placeOfZip(zip), stateOfZip(zip)] : [null, null]
    if (!zip || !place || !state || !isState(state)) {
      if (member) us = plus(us, count, member)
      continue
    }
    us = plus(us, count, member)
    add(states, state, count, member)
    add(zips, zip, count, member)
    if (member) towns.set(place.id, (towns.get(place.id) ?? 0) + count)
    const district = districtOfZip(zip)
    if (district) add(districts, district, count, member)
  }
  return { us, states, districts, towns, zips }
}

/** The numbers within 50 miles of a spot: of every ZIP code whose centre lies there. */
function countsNear(spot: Spot, zips: Tally): Counted {
  let sum = NONE
  for (const [zip, counts] of zips) {
    if (milesWithin(zip, spot) === null) continue
    sum = { members: sum.members + counts.members, newsletter: sum.newsletter + counts.newsletter }
  }
  return sum
}

/** A local group or an event with what the lists ask of it, which the page does not get. */
type Placed<T> = { item: T; spot: Spot; state: string; district: string | null }

const milesTo = (from: Spot | null, to: Spot) =>
  from ? milesApart([from.lat, from.lon], [to.lat, to.lon]) : null

/** Nearest first; what has no miles last, in the order it came. */
const byMiles = (a: { miles: number | null }, b: { miles: number | null }) =>
  (a.miles ?? Infinity) - (b.miles ?? Infinity)

const byMembers = (a: { members: number }, b: { members: number }) => b.members - a.members

/**
 * Rule 54, with rules 6 and 40: the map as `person` sees it, of `selection`: null for whoever
 * is not in the hub, and for a selection that there is not: a local group they may not see or
 * that has no place, an event that is over or online, their own ZIP code when they have none.
 */
export async function getMap(
  person: Person,
  selection: Selection,
  now = new Date(),
): Promise<MapData | null> {
  if (!inHub(person)) return null
  const [counted, teams, everyone, calendar] = await Promise.all([
    countPeople(),
    listTeams(person),
    listPeople(person),
    listEvents(now),
  ])
  // Rule 54: how many more are on the newsletter is an admin's alone (since 2026-12-01).
  const given = ({ members, newsletter }: Counted): Counts =>
    isAdmin(person) ? { members, newsletter } : { members }
  const areaCounts = (counts: Counted | undefined, groups: number): AreaCounts => ({
    ...given(counts ?? NONE),
    groups,
  })

  // The local groups, at the centre of their town's area (Spec, Access and privacy, 5): the
  // area of their ZIP code, which of a group created since 2026-11-29 is the one nearest its
  // town's Census point (data/teams.ts, `createCommunity`), and of an older one, or of one in a
  // town the Census does not know, its creator's. Either stays in here: the town area alone
  // says where a group is. A hidden one is on no map, its manager's neither, and one without a
  // ZIP code has no place.
  const shown = teams.local.filter((team) => !team.hidden)
  const zips = await prisma.group.findMany({
    where: { id: { in: shown.map(({ id }) => id) } },
    select: { id: true, zip: true },
  })
  const placedGroups: Placed<TeamCard>[] = shown.flatMap((team) => {
    const zip = zips.find(({ id }) => id === team.id)?.zip
    const place = zip ? placeOfZip(zip) : null
    if (!place) return []
    const spot = { lat: place.lat, lon: place.lon, x: place.x, y: place.y }
    return [{ item: team, spot, state: place.state, district: place.district }]
  })
  const groupFrom = (from: Spot | null) =>
    function group({ item, spot, state }: Placed<TeamCard>): MapGroup {
      return {
        ...item,
        line: lineOf(item.description),
        state,
        miles: milesTo(from, spot),
        x: spot.x,
        y: spot.y,
        path: mapPath({ kind: 'group', slug: item.slug }),
      }
    }

  // The events: one in person lies in the state and district of its venue's ZIP code area
  // (`zipOfVenue`). One without coordinates is online, and one whose venue is off the map
  // (abroad, a territory) has no place either: both are the whole US's list's alone.
  const today = hubToday(now)
  const placedEvents: (Placed<LumaEvent> | { item: LumaEvent; spot: null })[] = calendar.map(
    (item) => {
      const zip = item.venue && zipOfVenue(item.venue)
      const state = zip ? stateOfZip(zip) : null
      if (!item.venue || !zip || !state) return { item, spot: null }
      const spot = spotAt(item.venue.lat, item.venue.lon)
      return { item, spot, state, district: districtOfZip(zip) }
    },
  )
  const inPerson = placedEvents.filter((event): event is Placed<LumaEvent> => event.spot !== null)
  const eventFrom = (from: Spot | null) =>
    function event(placed: (typeof placedEvents)[number]): MapEvent {
      const { item, spot } = placed
      const zip = item.venue && zipOfVenue(item.venue)
      const zone = placed.spot ? timeZoneOf(placed.state) : EASTERN
      const town = zip ? placeOf({ zip, state: stateOfZip(zip) }) : null
      return {
        id: item.id,
        title: item.title,
        ...eventStartLabels(item.start, zone, today),
        url: item.url,
        online: item.venue === null,
        venue: item.venue ? (item.venue.name ?? town) : null,
        state: placed.spot ? placed.state : null,
        x: spot?.x ?? null,
        y: spot?.y ?? null,
        miles: spot ? milesTo(from, spot) : null,
        path: spot ? mapPath({ kind: 'event', id: item.id }) : null,
      }
    }

  // The viewer's own ZIP code, which their own view is around: theirs alone. On the map their
  // town area's dot is theirs.
  const own = person.zip ? spotOfZip(person.zip) : null
  const you: MapData['you'] = own && {
    town: placeOf(person),
    place: placeOfZip(person.zip!)!.id,
    path: mapPath({ kind: 'you' }),
  }

  // Rule 6: the members (Spec, Terms, 1: whoever is in the hub), the viewer among them, each
  // where they live, which stays in here. Who has no ZIP code on the map has no spot, and is in
  // no area but the US.
  const members = (everyone ?? []).map((one) => {
    const spot = one.zip ? spotOfZip(one.zip) : null
    if (!one.zip || !spot) return { one, spot: null, state: null, district: null }
    return { one, spot, state: stateOfZip(one.zip), district: districtOfZip(one.zip) }
  })
  type Member = (typeof members)[number]
  // Their miles from a spot, in steps of 5 (Spec, Access and privacy, 4), the viewer's own
  // ZIP code too; none without a spot of their own. The viewer is 0 miles from their own.
  const personFrom = (from: Spot | null) =>
    function row({ one, spot }: Member): MapPerson {
      const { id, name, standing, isAdmin, leads, interests, hours, messaging } = one
      const you = id === person.id
      const miles = spot && from ? personMiles([from.lat, from.lon], one.zip) : null
      return {
        ...{ id, name, standing, isAdmin, leads, interests, hours, messaging },
        town: placeOf(one),
        miles: you && from === own && spot ? 0 : miles,
        you,
      }
    }
  // Nearest first (by the miles the page says, then by name as `listPeople` gives them: the
  // order tells no more than the steps of 5 do), and last whoever has no spot on the map; where
  // the miles are the viewer's (an area's list, their own view), the viewer first, also without
  // a spot of their own (Spec, People, 1 and 2; since 2026-12-01: before, they stood last of the
  // US's list, behind "Show 50 more").
  const peopleOf = (list: Member[], from: Spot | null): MapPerson[] => {
    const row = personFrom(from)
    const placed = list.filter(({ spot }) => spot !== null)
    const rows = [...placed.map(row).sort(byMiles), ...list.filter(({ spot }) => !spot).map(row)]
    if (from !== own) return rows
    return [...rows.filter(({ you }) => you), ...rows.filter(({ you }) => !you)]
  }

  const localGroups = placedGroups.filter(({ item }) => item.kind === 'local_group')
  const groupsIn = (key: 'state' | 'district', code: string) =>
    localGroups.filter((group) => group[key] === code).length
  const share = (code: string, counts: Counts | undefined) =>
    ((counts?.members ?? 0) / residentsOf(code)) * 1_000_000
  const stateRow = (code: string): AreaRow => ({
    code,
    name: STATES[code].name,
    path: mapPath({ kind: 'state', state: code }),
    ...areaCounts(counted.states.get(code), groupsIn('state', code)),
    share: share(code, counted.states.get(code)),
  })
  const districtRow = (code: string): AreaRow => ({
    code,
    name: districtName(code),
    path: mapPath({ kind: 'district', district: code }),
    ...areaCounts(counted.districts.get(code), groupsIn('district', code)),
    share: share(code, counted.districts.get(code)),
  })
  const districtsIn = (state: string) =>
    DISTRICTS.filter((code) => code.startsWith(`${state}-`)).map(districtRow)
  const us = areaCounts(counted.us, localGroups.length)
  const usCrumb = { name: 'United States', path: mapPath({ kind: 'us' }) }
  const stateCrumb = (code: string) => ({ name: STATES[code].name, path: stateRow(code).path })

  const base = {
    selection,
    us,
    states: Object.keys(STATES)
      .map(stateRow)
      .sort((a, b) => a.name.localeCompare(b.name)),
    dots: PLACES.flatMap((place): Dot[] => {
      const count = counted.towns.get(place.id)
      const { id, name, state, x, y } = place
      const path = mapPath({ kind: 'place', id })
      return count ? [{ id, name, state, x, y, path, members: count }] : []
    }),
    largest: Math.max(0, ...counted.towns.values()),
    groups: placedGroups.map(groupFrom(own)),
    events: inPerson.map(eventFrom(own)),
    you,
    needsZip: !person.zip || stateOfZip(person.zip) === null,
    canCreate: !teams.inLocal,
  }

  /** An area's panel: what lies in it, nearest the viewer first. */
  const area = (
    name: string,
    counts: AreaCounts,
    within: (where: { state: string | null; district: string | null }) => boolean,
    below: AreaPanel['below'],
    online: boolean,
    towns: Dot[] | null = null,
  ): AreaPanel => ({
    kind: 'area',
    name,
    counts,
    groups: placedGroups.filter(within).map(groupFrom(own)).sort(byMiles),
    events: placedEvents
      .filter((event) => (event.spot ? within(event) : online))
      .map(eventFrom(own)),
    people: peopleOf(members.filter(within), own),
    below,
    towns,
  })

  if (selection.kind === 'us') {
    const below = { title: 'States' as const, rows: [...base.states].sort(byMembers) }
    const panel = area('United States', us, () => true, below, true)
    return { ...base, view: US_VIEW, crumbs: [], state: null, districts: null, panel }
  }

  if (selection.kind === 'state' || selection.kind === 'district') {
    const district = selection.kind === 'district' ? selection.district : null
    const state = selection.kind === 'state' ? selection.state : selection.district.slice(0, 2)
    const shapes = await districtsOf(state)
    const districts = districtsIn(state)
    const panel = district
      ? area(
          districtName(district),
          districtRow(district),
          (where) => where.district === district,
          null,
          false,
        )
      : area(
          STATES[state].name,
          stateRow(state),
          (where) => where.state === state,
          { title: 'Districts', rows: [...districts].sort(byMembers) },
          false,
          base.dots.filter((dot) => dot.state === state).sort(byMembers),
        )
    return {
      ...base,
      view: viewOf(district ? shapes.districts[district].box : shapes.box),
      crumbs: district ? [usCrumb, stateCrumb(state)] : [usCrumb],
      state,
      districts,
      panel,
    }
  }

  // A point: what is within 50 miles of it. `state` is the one it lies in, whose districts the
  // map draws around it.
  const point = (():
    (Pick<PointPanel, 'of' | 'name' | 'group' | 'event' | 'spot'> & { state: string }) | null => {
    if (selection.kind === 'you') {
      const state = person.zip && stateOfZip(person.zip)
      if (!you || !state) return null
      const name = you.town ?? STATES[state].name
      return { of: 'you', name, group: null, event: null, spot: own!, state }
    }
    if (selection.kind === 'place') {
      const place = placeById(selection.id)
      if (!place) return null
      const spot = { lat: place.lat, lon: place.lon, x: place.x, y: place.y }
      const name = placeName(place)
      return { of: 'place', name, group: null, event: null, spot, state: place.state }
    }
    if (selection.kind === 'group') {
      const placed = placedGroups.find(({ item }) => item.slug === selection.slug)
      if (!placed) return null
      const group = groupFrom(own)(placed)
      const { spot, state } = placed
      return { of: 'group', name: group.name, group, event: null, spot, state }
    }
    const placed = inPerson.find(({ item }) => item.id === selection.id)
    if (!placed) return null
    const event = eventFrom(own)(placed)
    const { spot, state } = placed
    return { of: 'event', name: event.title, group: null, event, spot, state }
  })()
  if (!point) return null
  const { state, ...selected } = point
  const from = point.spot
  const ring = ringOf(from)
  const within = <T extends { miles: number | null }>(list: T[]) =>
    list.filter((one) => one.miles !== null && one.miles <= NEARBY_MILES)
  // But the event itself, which the point's card is.
  const eventsFrom = inPerson.map(eventFrom(from)).filter(({ id }) => id !== point.event?.id)
  const eventsNear = within(eventsFrom)
  const around = new Set(placesWithin(from).map(({ place }) => place.id))
  const panel: PointPanel = {
    kind: 'point',
    ...selected,
    ring,
    near: given(countsNear(from, counted.zips)),
    groups: within(placedGroups.map(groupFrom(from)))
      .filter(({ slug }) => slug !== point.group?.slug)
      .sort(byMiles),
    events: eventsNear,
    nearestEvent: eventsNear.length > 0 ? null : ([...eventsFrom].sort(byMiles)[0] ?? null),
    people: peopleOf(
      members.filter(({ one, spot }) => spot && milesWithin(one.zip!, from) !== null),
      from,
    ),
    towns: base.dots.filter(({ id }) => around.has(id)).sort(byMembers),
  }
  return {
    ...base,
    view: viewOf(ring.box, 0.1),
    crumbs: [usCrumb, stateCrumb(state)],
    state,
    districts: districtsIn(state),
    panel,
  }
}

/** Our next online event, as the line below the title of Projects says it. */
export type NextEvent = Pick<MapEvent, 'title' | 'day' | 'time' | 'url'>

/**
 * The line below the title of Projects (the vault's task "add an editable message box and a
 * next-event reminder to the hub home page"): the soonest of our online events that is not
 * over, its day and hour by Eastern time, as the map says an online one's; null when there is
 * none, and for whoever is not in the hub.
 */
export async function nextOnlineEvent(person: Person, now = new Date()): Promise<NextEvent | null> {
  if (!inHub(person)) return null
  const event = (await listEvents(now)).find(({ venue }) => venue === null)
  if (!event) return null
  const { day, time } = eventStartLabels(event.start, EASTERN, hubToday(now))
  return { title: event.title, day, time, url: event.url }
}
