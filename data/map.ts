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
  nearestZip,
  placeById,
  placeName,
  placeOfZip,
  PLACES,
  placesWithin,
  ringOf,
  roundedMiles,
  spotAt,
  spotOfZip,
  STATES,
  timeZoneOf,
  US_VIEW,
  viewOf,
  type Place,
  type Ring,
  type Selection,
  type Spot,
  type ViewBox,
} from '@/lib/map'
import { milesApart, placeOf, stateOfZip } from '@/lib/zip'
import type { Person } from './people'
import { prisma } from './prisma'
import { listPeople, type PersonRow } from './profiles'
import { IN_HUB, inHub } from './rules'
import { listTeams, type TeamCard } from './teams'

// The map (the vault's task "add a events and groups map", merged spec 1 to 4; rule 53 of
// data/rules.ts): one function, `getMap`, gives the page everything it shows a viewer of a
// selection: the numbers of every state, district and place, the local groups and the events
// as marks, and the panel's lists. The shapes it draws them on are lib/map.ts's, which are
// nobody's secret. Who is where it says of whoever is in the hub alone (rule 6: `listPeople`),
// which local groups there are as Teams does (rule 40: `listTeams`).

/** Rule 53: how many signed up, and how many of them are in the hub. Numbers, never who. */
export type Counts = { signedUp: number; inHub: number }

/** An area's numbers: also how many local groups it has, of those the viewer may see. */
export type AreaCounts = Counts & { groups: number }

/** A state or a district in a list, and as the map labels it on hover: with its own view. */
export type AreaRow = AreaCounts & { code: string; name: string; path: string }

/** A place's dot: where it is, and how many it stands for. Only places where somebody signed up. */
export type Dot = Counts & {
  id: string
  name: string
  state: string
  x: number
  y: number
  path: string
}

/**
 * A local group, forming or established, as Teams' card has it (`TeamCard`: its status by
 * `kind`, its town in `place`, its `size`, the viewer's `role` in it and their `way` in, which
 * `JoinTeam` of components/team-card.tsx takes), on the map: at its place's centre, never at
 * its ZIP code, which of a forming group is its creator's. `miles` are from there too: to the
 * viewer's own ZIP code in an area's lists and Near you, to the point in a point's.
 */
export type MapGroup = TeamCard & {
  /** The first line of its description. */
  line: string
  /** Its place's state: Alaska and Hawaii are insets of the map. */
  state: string
  x: number
  y: number
  /** Its own view: /map/groups/<slug>. */
  path: string
}

/**
 * One of our upcoming events (lib/luma.ts). In person, it has a venue and a place on the map;
 * online, neither, and no view of its own: it is listed for the whole US alone.
 */
export type MapEvent = {
  id: string
  title: string
  /** "Sat, Dec 5" and "12:00 PM EST", by the clock at its venue; online, in Eastern time. */
  day: string
  time: string
  /** Its page at Luma: "RSVP on Luma". */
  url: string
  online: boolean
  /** As Luma words it, "Union Square Park, 201 Park Ave S, New York, NY 10003"; else its town. */
  venue: string | null
  /** The state it is in; null online. */
  state: string | null
  x: number | null
  y: number | null
  /** As a group's: from the viewer's own ZIP code, or from the point. Null online. */
  miles: number | null
  /** Its own view, /map/events/<id>; none online. */
  path: string | null
}

/**
 * Someone in the hub, as a compact row that opens their profile (rule 6): never their ZIP code.
 * `miles` from the viewer's own ZIP code are whole miles, as on People; from any other point
 * they are in steps of 5 (merged spec 4.5: `roundedMiles`). Null where either has no ZIP code.
 */
export type MapPerson = Pick<PersonRow, 'id' | 'name' | 'standing' | 'isAdmin' | 'leads'> & {
  /** "Asheville, NC". */
  town: string | null
  miles: number | null
}

/**
 * The panel of an area (merged spec 3): its numbers, its events soonest first (for the US the
 * online ones too), its local groups and the people in the hub who live in it, both nearest
 * the viewer first, and the areas below it by count: the states of the US, the districts of a
 * state, none of a district. `towns` are a state's places where somebody signed up, by count:
 * a phone's way to its dots; none of the US, whose states say it, nor of a district, which a
 * place is no part of.
 */
export type AreaPanel = {
  kind: 'area'
  name: string
  counts: AreaCounts
  events: MapEvent[]
  groups: MapGroup[]
  below: { title: 'States' | 'Districts'; rows: AreaRow[] } | null
  towns: Dot[] | null
  people: MapPerson[]
}

/**
 * The panel of a point (merged spec 3): what it is (`of`, and the group or the event itself
 * for their card, with their miles from the viewer's own ZIP code), the numbers within 50 miles
 * of it (the places whose centre lies there), the other local groups within 50 miles nearest
 * first, the other events within 50 miles soonest first, or where there is none the nearest
 * one (`nearestEvent`), and everyone in the hub who has a ZIP code, nearest first. `towns`
 * are the places within 50 miles where somebody signed up, by count: what `near` sums.
 */
export type PointPanel = {
  kind: 'point'
  of: 'you' | 'place' | 'group' | 'event'
  /** The town, "Asheville, NC"; a group's name; an event's title. */
  name: string
  group: MapGroup | null
  event: MapEvent | null
  spot: Spot
  ring: Ring
  near: Counts
  groups: MapGroup[]
  events: MapEvent[]
  nearestEvent: MapEvent | null
  towns: Dot[]
  people: MapPerson[]
}

export type MapData = {
  selection: Selection
  /** What the map zooms to (merged spec 2.3). */
  view: ViewBox
  /** The areas above the selection, the US first: each a link. None for the US itself. */
  crumbs: { name: string; path: string }[]
  us: AreaCounts
  /** Every state, by its name: its numbers, for its shape of lib/map.ts (`STATES`). */
  states: AreaRow[]
  /** The state whose districts the map draws (a state's view, a district's); else null. */
  state: string | null
  /** That state's districts, in their order: their numbers, for their shapes (`districtsOf`). */
  districts: AreaRow[] | null
  dots: Dot[]
  /** The highest count of any place: what `dotRadius` sizes the dots by. */
  largest: number
  /** Every local group of the map, as a mark. */
  groups: MapGroup[]
  /** Every upcoming event in person, soonest first, as a mark with its day. */
  events: MapEvent[]
  /**
   * The viewer's own ZIP code, for them alone: where it is, the ring around it, and what the
   * US's panel says first, "Near you": their town, the numbers within 50 miles, the nearest
   * local group there. Null without a ZIP code on the map: the page asks for one (/me/edit).
   * Never their district: a ZIP code cannot know (merged spec 4.6).
   */
  you: {
    town: string | null
    spot: Spot
    ring: Ring
    near: Counts
    group: MapGroup | null
    path: string
  } | null
  /** Whether "Create your local group" is theirs: whoever is in a local group creates none (rule 42). */
  canCreate: boolean
  panel: AreaPanel | PointPanel
}

type Tally = Map<string, Counts>

function add(tally: Tally, key: string, count: number, inside: boolean): void {
  const counts = tally.get(key) ?? { signedUp: 0, inHub: 0 }
  tally.set(key, {
    signedUp: counts.signedUp + count,
    inHub: counts.inHub + (inside ? count : 0),
  })
}

const NONE: Counts = { signedUp: 0, inHub: 0 }

/**
 * Rule 53: how many people signed up, and how many of them are in the hub, in all and per
 * state, district and place. Counted is whoever has a ZIP code on the map and has confirmed
 * their email address or is in the hub (merged spec 1.1: the website's form takes anybody's
 * address, so an unconfirmed one counts for nothing). The ZIP codes stay in here.
 */
async function countPeople() {
  const rows = await prisma.user.groupBy({
    by: ['zip', 'standing'],
    where: { zip: { not: null }, OR: [{ emailVerified: true }, IN_HUB] },
    _count: { _all: true },
  })
  const [states, districts, places]: Tally[] = [new Map(), new Map(), new Map()]
  let us = NONE
  for (const { zip, standing, _count } of rows) {
    const [place, state] = [placeOfZip(zip!), stateOfZip(zip!)]
    if (!place || !state || !isState(state)) continue
    const [count, inside] = [_count._all, inHub({ standing })]
    us = { signedUp: us.signedUp + count, inHub: us.inHub + (inside ? count : 0) }
    add(states, state, count, inside)
    add(places, place.id, count, inside)
    const district = districtOfZip(zip!)
    if (district) add(districts, district, count, inside)
  }
  return { us, states, districts, places }
}

/** The numbers of the places whose centre lies within 50 miles of a spot (merged spec 4.4). */
function countsNear(spot: Spot, places: Tally): Counts {
  let near = NONE
  for (const place of PLACES) {
    const counts = places.get(place.id)
    if (!counts || milesApart([spot.lat, spot.lon], [place.lat, place.lon]) > NEARBY_MILES) continue
    near = { signedUp: near.signedUp + counts.signedUp, inHub: near.inHub + counts.inHub }
  }
  return near
}

/** A local group or an event with what the lists ask of it, which the page does not get. */
type Placed<T> = { item: T; spot: Spot; state: string; district: string | null }

const milesTo = (from: Spot | null, to: Spot) =>
  from ? milesApart([from.lat, from.lon], [to.lat, to.lon]) : null

/** Nearest first; what has no miles last, in the order it came. */
const byMiles = (a: { miles: number | null }, b: { miles: number | null }) =>
  (a.miles ?? Infinity) - (b.miles ?? Infinity)

/**
 * Rule 53, with rules 6 and 40: the map as `person` sees it, of `selection`: null for whoever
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
  const areaCounts = (counts: Counts | undefined, groups: number): AreaCounts => ({
    ...(counts ?? NONE),
    groups,
  })

  // The local groups, where their place is: the ZIP code that says which stays in here. A
  // hidden one is on no map, its manager's neither, and one without a ZIP code has no place.
  const shown = teams.local.filter((team) => !team.hidden)
  const zips = await prisma.group.findMany({
    where: { id: { in: shown.map(({ id }) => id) } },
    select: { id: true, zip: true },
  })
  const placedGroups: (Placed<TeamCard> & { place: Place })[] = shown.flatMap((team) => {
    const zip = zips.find(({ id }) => id === team.id)?.zip
    const place = zip ? placeOfZip(zip) : null
    if (!place) return []
    const spot = { lat: place.lat, lon: place.lon, x: place.x, y: place.y }
    return [{ item: team, place, spot, state: place.state, district: place.district }]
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

  // The events: one in person lies where the nearest ZIP code area does, by state and district.
  const today = hubToday(now)
  const placedEvents: (Placed<LumaEvent> | { item: LumaEvent; spot: null })[] = calendar.map(
    (item) => {
      const zip = item.venue && nearestZip(item.venue.lat, item.venue.lon)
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
      const zip = item.venue && nearestZip(item.venue.lat, item.venue.lon)
      const zone = placed.spot ? timeZoneOf(placed.state) : 'America/New_York'
      const town = zip ? placeOf({ zip, state: stateOfZip(zip) }) : null
      return {
        id: item.id,
        title: item.title,
        ...eventStartLabels(item.start, zone, today),
        url: item.url,
        online: spot === null,
        venue: spot ? (item.venue?.name ?? town) : null,
        state: placed.spot ? placed.state : null,
        x: spot?.x ?? null,
        y: spot?.y ?? null,
        miles: spot ? milesTo(from, spot) : null,
        path: spot ? mapPath({ kind: 'event', id: item.id }) : null,
      }
    }

  // The viewer's own ZIP code: theirs alone.
  const own = person.zip ? spotOfZip(person.zip) : null
  const nearOwn = own
    ? placedGroups
        .map(groupFrom(own))
        .filter((group) => group.miles !== null && group.miles <= NEARBY_MILES)
        .sort(byMiles)
    : []
  const you: MapData['you'] = own && {
    town: placeOf(person),
    spot: own,
    ring: ringOf(own),
    near: countsNear(own, counted.places),
    group: nearOwn[0] ?? null,
    path: mapPath({ kind: 'you' }),
  }

  // Rule 6: who is in the hub, as People lists them, with their miles from a spot: whole miles
  // from the viewer's own ZIP code, steps of 5 from any other point.
  const personFrom = (from: Spot | null, rounded: boolean) =>
    function row(one: PersonRow): MapPerson {
      const spot = one.zip ? spotOfZip(one.zip) : null
      const miles = spot && milesTo(from, spot)
      const { id, name, standing, isAdmin, leads } = one
      return {
        ...{ id, name, standing, isAdmin, leads },
        town: placeOf(one),
        miles: miles === null ? null : rounded ? roundedMiles(miles) : miles,
      }
    }
  const people = everyone ?? []

  const groupsIn = (key: 'state' | 'district', code: string) =>
    placedGroups.filter((group) => group[key] === code).length
  const stateRow = (code: string): AreaRow => ({
    code,
    name: STATES[code].name,
    path: mapPath({ kind: 'state', state: code }),
    ...areaCounts(counted.states.get(code), groupsIn('state', code)),
  })
  const districtRow = (code: string): AreaRow => ({
    code,
    name: districtName(code),
    path: mapPath({ kind: 'district', district: code }),
    ...areaCounts(counted.districts.get(code), groupsIn('district', code)),
  })
  const byCount = (a: Counts, b: Counts) => b.signedUp - a.signedUp
  const us = areaCounts(counted.us, placedGroups.length)
  const usCrumb = { name: 'United States', path: mapPath({ kind: 'us' }) }
  const stateCrumb = (code: string) => ({ name: STATES[code].name, path: stateRow(code).path })

  const base = {
    selection,
    us,
    states: Object.keys(STATES)
      .map(stateRow)
      .sort((a, b) => a.name.localeCompare(b.name)),
    dots: PLACES.flatMap((place): Dot[] => {
      const counts = counted.places.get(place.id)
      const { id, name, state, x, y } = place
      const path = mapPath({ kind: 'place', id })
      return counts ? [{ id, name, state, x, y, path, ...counts }] : []
    }),
    largest: Math.max(0, ...[...counted.places.values()].map(({ signedUp }) => signedUp)),
    groups: placedGroups.map(groupFrom(own)),
    events: inPerson.map(eventFrom(own)),
    you,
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
    events: placedEvents
      .filter((event) => (event.spot ? within(event) : online))
      .map(eventFrom(own)),
    groups: placedGroups.filter(within).map(groupFrom(own)).sort(byMiles),
    below,
    towns,
    people: people
      .filter(({ zip }) =>
        within({
          state: zip ? stateOfZip(zip) : null,
          district: zip ? districtOfZip(zip) : null,
        }),
      )
      .map(personFrom(own, false))
      .sort(byMiles),
  })

  if (selection.kind === 'us') {
    const below = { title: 'States' as const, rows: [...base.states].sort(byCount) }
    const panel = area('United States', us, () => true, below, true)
    return { ...base, view: US_VIEW, crumbs: [], state: null, districts: null, panel }
  }

  if (selection.kind === 'state' || selection.kind === 'district') {
    const district = selection.kind === 'district' ? selection.district : null
    const state = selection.kind === 'state' ? selection.state : selection.district.slice(0, 2)
    const shapes = await districtsOf(state)
    const districts = DISTRICTS.filter((code) => code.startsWith(`${state}-`)).map(districtRow)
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
          { title: 'Districts', rows: [...districts].sort(byCount) },
          false,
          base.dots.filter((dot) => dot.state === state).sort(byCount),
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

  // A point: what is within 50 miles of it.
  const point = (():
    | (Pick<PointPanel, 'of' | 'name' | 'group' | 'event' | 'spot'> & {
        state: string | null
      })
    | null => {
    if (selection.kind === 'you') {
      const name = you?.town ?? 'Near you'
      return you && { of: 'you', name, group: null, event: null, spot: you.spot, state: null }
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
  const near = <T extends { miles: number | null }>(list: T[]) =>
    list.filter((one) => one.miles !== null && one.miles <= NEARBY_MILES)
  // But the event itself, which the point's card is.
  const eventsFrom = inPerson.map(eventFrom(from)).filter(({ id }) => id !== point.event?.id)
  const eventsNear = near(eventsFrom)
  const around = new Set(placesWithin(from).map(({ place }) => place.id))
  const panel: PointPanel = {
    kind: 'point',
    ...selected,
    ring,
    near: countsNear(from, counted.places),
    groups: near(placedGroups.map(groupFrom(from)))
      .filter(({ slug }) => slug !== point.group?.slug)
      .sort(byMiles),
    events: eventsNear,
    nearestEvent: eventsNear.length > 0 ? null : ([...eventsFrom].sort(byMiles)[0] ?? null),
    towns: base.dots.filter(({ id }) => around.has(id)).sort(byCount),
    people: people
      .map(personFrom(from, point.of !== 'you'))
      .filter((one) => one.miles !== null)
      // By the miles the page says, then by name as `listPeople` gives them: the order tells no
      // more than the steps of 5 do.
      .sort(byMiles),
  }
  return {
    ...base,
    view: viewOf(ring.box, 0.1),
    crumbs: state ? [usCrumb, stateCrumb(state)] : [usCrumb],
    state: null,
    districts: null,
    panel,
  }
}
