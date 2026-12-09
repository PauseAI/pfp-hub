// The map's geography (the vault's task "add a events and groups map", Spec, Terms and The
// map): the town areas (`Place`) members are counted in, which town area and district a ZIP
// code belongs to, where a local group stands, how many people live in a state or a district, what a path below /map
// selects, the 50-mile ring, and, handed on from lib/map-shapes.ts,
// the states and districts that `npm run generate-map` drew ahead of time (lib/map/), the view
// each selection zooms to, how a dot is sized and how an area is shaded. Server code only: it
// holds the table of every ZIP code. data/map.ts counts with it; the page's panel reads from
// it, and the map itself, which the browser draws too, from lib/map-shapes.ts.
import { NEARBY_MILES } from './links'
import placeData from './map/places.json'
import zipData from './map/zips.json'
import { isState, round, STATES, type Box } from './map-shapes'
import { pointOfTown, townKey } from './places'
import { POPULATION } from './population'
import { project, ringAround } from './projection'
import centroidData from './zip-centroids.json'
import { milesApart, nearestZip, pointOfZip, stateOfZip } from './zip'

export * from './map-shapes'

export type PlaceRow = {
  id: string
  name: string
  state: string
  lat: number
  lon: number
  x: number
  y: number
  district: string
}
export type ZipFile = {
  /** Every district's code, in order: what the numbers below point at. */
  districts: string[]
  /** A ZIP code area's district: the one that holds its internal point. */
  zips: Record<string, number>
  /** A region of ZIP codes (their first three digits): its place, and its middle's district. */
  regions: Record<string, number[]>
}

const zips = zipData as ZipFile

/** Every district of the 120th Congress by its code, "NY-12", in the order of the states. */
export const DISTRICTS: readonly string[] = zips.districts

const districtSet = new Set(DISTRICTS)

/** Whether this is a district's code: "NY-12", "AK-AL". */
export function isDistrict(code: string): boolean {
  return districtSet.has(code)
}

/**
 * A district as the pages name it: its code, "NY-12"; a state's one district at large by the
 * state, "Alaska at large".
 */
export function districtName(code: string): string {
  return code.endsWith('-AL') ? `${STATES[code.slice(0, 2)].name} at large` : code
}

/**
 * How many people live in a state ("NY") or a district ("NY-12"): what the shading divides its
 * members by (Spec, The map, 4.2). A state's is the Census Bureau's estimate
 * (lib/population.ts); a district's is its state's divided by its districts, which is what a
 * district is drawn to hold.
 */
export function residentsOf(code: string): number {
  const state = code.slice(0, 2)
  if (code.length === 2) return POPULATION[state]
  return POPULATION[state] / DISTRICTS.filter((other) => other.startsWith(`${state}-`)).length
}

/**
 * A town area (Spec, Terms, 3), in the code a place: the regions of ZIP codes that are a
 * town's, with a fixed centre, on the globe and on the map, that does not depend on who lives
 * there. Members are counted per place, never per ZIP code.
 */
export type Place = PlaceRow

export const PLACES: readonly Place[] = placeData

const placesById = new Map(PLACES.map((place) => [place.id, place]))

export function placeById(id: string): Place | null {
  return placesById.get(id) ?? null
}

/** A place as the pages name it: "Asheville, NC". */
export function placeName(place: Pick<Place, 'name' | 'state'>): string {
  return `${place.name}, ${place.state}`
}

const elsewhere = new Map<string, Place>()

/**
 * The place a ZIP code belongs to: its region's. Three ZIP codes lie in another state than
 * their region's town (73960, Texhoma, Texas, in the region of Guymon, Oklahoma; 83414, Alta,
 * Wyoming, in Idaho Falls's; 06390, Fishers Island, New York, in Norwich, Connecticut's): theirs
 * is the nearest place of their own state, so that a state's towns hold its own members alone.
 * Null for a ZIP code that is not on the map: one of a territory, or of no region the Census
 * knows.
 */
export function placeOfZip(zip: string): Place | null {
  const region = zips.regions[zip.slice(0, 3)]
  const state = stateOfZip(zip)
  // A territory's ZIP code may share its first three digits with a state's (American Samoa's
  // with Hawaii's).
  if (!region || !state || !isState(state)) return null
  const place = PLACES[region[0]]
  if (place.state === state) return place
  let own = elsewhere.get(zip)
  if (!own) {
    const point = pointOfZip(zip)!
    const miles = (other: Place) => milesApart(point, [other.lat, other.lon])
    own = PLACES.filter((other) => other.state === state).reduce((a, b) =>
      miles(b) < miles(a) ? b : a,
    )
    elsewhere.set(zip, own)
  }
  return own
}

/**
 * The district a ZIP code is counted in (Spec, Terms, 4): the one that holds its area's
 * internal point, and of a ZIP code without an area of its own the one that holds its region's
 * middle. A ZIP code area can lie in several districts, so this is wrong for some of its
 * people (6 to 9 in 100); the pages count by district and never say it of a person. A ZIP code area across a state line whose internal point lies in the next state (82930,
 * Evanston, Wyoming, in Utah's; 42223, Fort Campbell, Kentucky, in Tennessee's) is counted in
 * its region's district, of its own state, so that a state's numbers are the sum of its
 * districts'. Null off the map.
 */
export function districtOfZip(zip: string): string | null {
  if (!placeOfZip(zip)) return null
  const region = zips.regions[zip.slice(0, 3)][1]
  const own = DISTRICTS[zips.zips[zip] ?? region]
  return own.startsWith(`${stateOfZip(zip)}-`) ? own : DISTRICTS[region]
}

// The states by the time most of their people keep: what an event's day and hour are said in.
// prettier-ignore
const ZONES: Record<string, string> = {
  'America/New_York': 'CT DE DC FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV',
  'America/Chicago': 'AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI',
  'America/Denver': 'CO ID MT NM UT WY',
  'America/Phoenix': 'AZ',
  'America/Los_Angeles': 'CA NV OR WA',
  'America/Anchorage': 'AK',
  'Pacific/Honolulu': 'HI',
}

/** The time zone of most of a state: where an event in it starts by the clock. */
export function timeZoneOf(state: string): string {
  const zone = Object.keys(ZONES).find((name) => ZONES[name].split(' ').includes(state))
  return zone ?? 'America/New_York'
}

/** A spot of the US: where it is on the globe, and on the map. */
export type Spot = { lat: number; lon: number; x: number; y: number }

/** A spot of the US by its latitude and longitude: an event's venue. */
export function spotAt(lat: number, lon: number): Spot {
  const [x, y] = project(lat, lon)
  return { lat, lon, x: round(x), y: round(y) }
}

/** Where a ZIP code lies (lib/zip.ts, `pointOfZip`); null off the map. */
export function spotOfZip(zip: string): Spot | null {
  const point = placeOfZip(zip) && pointOfZip(zip)
  return point ? spotAt(point[0], point[1]) : null
}

/** Where a local circle or group stands, and the state and district it is counted in. */
export type GroupSpot = { spot: Spot; state: string; district: string | null }

const townSpots = new Map<string, GroupSpot | null>()

/**
 * Where a local circle or group stands (Spec, Access and privacy, 5: at its town's centre): at
 * its town's own point (lib/places.ts, `pointOfTown`), of its place, "Redwood City, CA", in the
 * district of that state's ZIP code nearest it. Where the Census has no town of that name in
 * that state (a borough, a township), at the centre of its ZIP code's town area, which of a
 * circle created before 2026-11-29 is its creator's, and so says no more of where they live
 * than the dots do; never at the ZIP code. Null with neither. Kept per town: the map asks with
 * every page.
 */
export function spotOfGroup(place: string, zip: string | null): GroupSpot | null {
  const at = place.lastIndexOf(', ')
  const [town, state] = [place.slice(0, at), place.slice(at + 2)]
  if (at > 0 && isState(state)) {
    const key = `${state} ${townKey(town)}`
    if (!townSpots.has(key)) townSpots.set(key, townSpot(town, state))
    const own = townSpots.get(key)
    if (own) return own
  }
  const area = zip ? placeOfZip(zip) : null
  if (!area) return null
  const spot = { lat: area.lat, lon: area.lon, x: area.x, y: area.y }
  return { spot, state: area.state, district: area.district }
}

function townSpot(town: string, state: string): GroupSpot | null {
  const point = pointOfTown(town, state)
  if (!point) return null
  const zip = nearestZip(point, state)
  return { spot: spotAt(point[0], point[1]), state, district: zip && districtOfZip(zip) }
}

/**
 * The miles from the centre of a ZIP code that is on the map to a spot, where that is within 50
 * miles (Spec, Terms, 6), or `within`; null farther, and off the map. Who is near a point on
 * the map, and within 40 who gets the email of a local group established near them (rule 64 of
 * data/rules.ts).
 */
export function milesWithin(
  zip: string,
  spot: Pick<Spot, 'lat' | 'lon'>,
  within = NEARBY_MILES,
): number | null {
  const point = placeOfZip(zip) && pointOfZip(zip)
  const miles = point ? milesApart([spot.lat, spot.lon], point) : null
  return miles !== null && miles <= within ? miles : null
}

const centroids: Record<string, number[]> = centroidData
const nearest = new Map<string, string | null>()

/**
 * The ZIP code area whose internal point is nearest a spot, of those on the map: what says
 * which state, district and town an event's venue is in. Null for a spot over 100 miles from
 * any (abroad). Kept per spot: an event is asked again with every page. (`nearestZip` of
 * lib/zip.ts is the nearest of one state, for a new local group's town.)
 */
export function zipAt(lat: number, lon: number): string | null {
  const key = `${lat},${lon}`
  const known = nearest.get(key)
  if (known !== undefined) return known
  let [best, least] = [null as string | null, Infinity]
  // On a plane first: degrees of longitude are shorter the further north.
  const narrow = Math.cos((lat * Math.PI) / 180)
  for (const zip in zips.zips) {
    const [zipLat, zipLon] = centroids[zip]
    const distance = (zipLat - lat) ** 2 + ((zipLon - lon) * narrow) ** 2
    if (distance < least) [best, least] = [zip, distance]
  }
  const found = best && milesApart([lat, lon], centroids[best]) <= 100 ? best : null
  nearest.set(key, found)
  return found
}

/**
 * The ZIP code area an event's venue lies in, which says its state, its district and its town:
 * the one its address names ("Union Square Park, 201 Park Ave S, New York, NY 10003"), where
 * that is one of the map within 25 miles of the venue's coordinates; else the nearest one
 * (`zipAt`), which near a state line can be the next state's. Null for a venue off the map: one
 * abroad, or in a territory.
 */
export function zipOfVenue(venue: {
  name: string | null
  lat: number
  lon: number
}): string | null {
  const named = [...(venue.name ?? '').matchAll(/\b[A-Z]{2} (\d{5})(?:-\d{4})?\b/g)].at(-1)?.[1]
  const point = named && placeOfZip(named) ? pointOfZip(named) : null
  if (named && point && milesApart([venue.lat, venue.lon], point) <= 25) return named
  return zipAt(venue.lat, venue.lon)
}

/** The places whose centre lies within `miles` of a spot, each with its miles, nearest first. */
export function placesWithin(
  spot: Pick<Spot, 'lat' | 'lon'>,
  miles = NEARBY_MILES,
): { place: Place; miles: number }[] {
  return PLACES.map((place) => ({
    place,
    miles: milesApart([spot.lat, spot.lon], [place.lat, place.lon]),
  }))
    .filter((near) => near.miles <= miles)
    .sort((a, b) => a.miles - b.miles)
}

// --- What a path below /map selects (Spec, The map, 2) ---

/**
 * What the map shows (Spec, Terms, 5): an area (the US, a state, a district) or a point (the
 * viewer's own ZIP code, a place, a local group, an in-person event). Each has its own path, so that Back and
 * sharing work.
 */
export type Selection =
  | { kind: 'us' }
  | { kind: 'state'; state: string }
  | { kind: 'district'; district: string }
  | { kind: 'you' }
  | { kind: 'place'; id: string }
  | { kind: 'group'; slug: string }
  | { kind: 'event'; id: string }

/** The last part of a group's or an event's path: letters, digits, hyphens and underscores. */
const NAME = /^[A-Za-z0-9_-]{1,100}$/

/**
 * The selection of a path below /map, from its parts after /map: none is the US, `ny` a state,
 * `ny-12` a district (`ak-al` a state's one district), `you` the viewer's own ZIP code,
 * `places/asheville-nc`, `groups/<slug>`, `events/<id>`. Null for anything else: a state, a
 * district or a place the map does not have, capitals, more parts. Whether a group or an event
 * exists the data-access module says (data/map.ts).
 */
export function selectionAt(parts: readonly string[] = []): Selection | null {
  const [first, second] = parts
  if (parts.length === 0) return { kind: 'us' }
  if (parts.length === 1) {
    const code = first.toUpperCase()
    if (first !== first.toLowerCase()) return null
    if (first === 'you') return { kind: 'you' }
    if (isState(code)) return { kind: 'state', state: code }
    return isDistrict(code) ? { kind: 'district', district: code } : null
  }
  if (parts.length !== 2 || !NAME.test(second)) return null
  if (first === 'places') return placeById(second) && { kind: 'place', id: second }
  if (first === 'groups') return { kind: 'group', slug: second }
  return first === 'events' ? { kind: 'event', id: second } : null
}

/** A selection's path: /map, /map/ny, /map/ny-12, /map/you, /map/places/asheville-nc, … */
export function mapPath(selection: Selection): string {
  switch (selection.kind) {
    case 'us':
      return '/map'
    case 'state':
      return `/map/${selection.state.toLowerCase()}`
    case 'district':
      return `/map/${selection.district.toLowerCase()}`
    case 'you':
      return '/map/you'
    case 'place':
      return `/map/places/${selection.id}`
    case 'group':
      return `/map/groups/${selection.slug}`
    case 'event':
      return `/map/events/${selection.id}`
  }
}

/** The 50-mile ring around a spot, as the map draws it: its path, its bounds, its centre. */
export type Ring = { d: string; box: Box; x: number; y: number }

/**
 * The ring of everything within `miles` of a spot (50: "near", as on Teams), to a hundredth of
 * a unit. Its bounds are what a point's view shows.
 */
export function ringOf(spot: Pick<Spot, 'lat' | 'lon'>, miles = NEARBY_MILES): Ring {
  const points = ringAround(spot.lat, spot.lon, miles).map(([x, y]) => [round(x), round(y)])
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)]
  const [x, y] = project(spot.lat, spot.lon)
  return {
    d: `M${points.map(([px, py]) => `${px} ${py}`).join('L')}Z`,
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)],
    x: round(x),
    y: round(y),
  }
}
