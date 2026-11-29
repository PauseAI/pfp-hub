// The map's geography (the vault's task "add a events and groups map", merged spec 1 and 2):
// the states and districts that `npm run generate-map` drew ahead of time (lib/map/), the places
// people are counted in, which place and district a ZIP code belongs to, what a path below
// /map selects, the view each selection zooms to, the 50-mile ring, and how a dot, a shade and
// a distance are sized. Server code only: it holds the table of every ZIP code. data/map.ts
// counts with it; the page draws from it.
import { NEARBY_MILES } from './links'
import placeData from './map/places.json'
import stateData from './map/states.json'
import zipData from './map/zips.json'
import { FRAME, project, ringAround, type Point } from './projection'
import centroidData from './zip-centroids.json'
import { milesApart, pointOfZip, stateOfZip } from './zip'

/** The bounds of a shape, in the frame's units: left, top, right, bottom. */
export type Box = [x0: number, y0: number, x1: number, y1: number]

/** What a view of the map shows: an `<svg>`'s `viewBox`. */
export type ViewBox = { x: number; y: number; width: number; height: number }

/** A shape of the map: its path (`d`), its bounds, and the middle of its largest part. */
export type Shape = { d: string; box: Box; at: Point }

// The files of lib/map/, as scripts/generate-map.ts writes them.
export type StateFile = Record<string, Shape & { name: string }>
export type DistrictFile = {
  /** The state's outline, of the same lines as its districts; none where it has one district. */
  outline: string | null
  box: Box
  districts: Record<string, Shape>
}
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

/**
 * The 50 states and DC by their two letters, each with its name, its outline for the whole US
 * (to a tenth of a unit), its bounds and a spot for its label. The map has no territories.
 */
export const STATES = stateData as unknown as StateFile

/** Whether these two letters are a state of the map: "NY", not "PR". */
export function isState(code: string): boolean {
  return Object.hasOwn(STATES, code)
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
 * A state's districts, each with its path (to a hundredth of a unit), and the state's own
 * outline made of the same lines: what the state's view and its districts' views draw. Read
 * when a state is in view, never all at once.
 */
export async function districtsOf(
  state: string,
): Promise<{ outline: string; box: Box; districts: Record<string, Shape> }> {
  if (!isState(state)) throw new Error(`No state ${state}`)
  const file = (await import(`./map/districts/${state}.json`)).default as DistrictFile
  // A state of one district is that district.
  return { ...file, outline: file.outline ?? Object.values(file.districts)[0].d }
}

/**
 * A place (merged spec 1.4): a town's area, the regions of ZIP codes that are that town's,
 * with a fixed centre, on the globe and on the map. People are counted per place, never per
 * ZIP code.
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

/**
 * The place a ZIP code belongs to: its region's. Null for a ZIP code that is not on the map:
 * one of a territory, or of no region the Census knows.
 */
export function placeOfZip(zip: string): Place | null {
  const region = zips.regions[zip.slice(0, 3)]
  // A territory's ZIP code may share its first three digits with a state's (American Samoa's
  // with Hawaii's).
  return region && isState(stateOfZip(zip) ?? '') ? PLACES[region[0]] : null
}

/**
 * The district a ZIP code is counted in (merged spec 1.5): the one that holds its area's
 * internal point, and of a ZIP code without an area of its own the one that holds its region's
 * middle. A ZIP code area can lie in several districts, so this is wrong for some of its
 * people (design-opus 7.4: 8 to 9 in 100); the pages never say it of a person (merged spec
 * 4.6). Null off the map.
 */
export function districtOfZip(zip: string): string | null {
  if (!placeOfZip(zip)) return null
  return DISTRICTS[zips.zips[zip] ?? zips.regions[zip.slice(0, 3)][1]]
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

const round = (value: number) => Math.round(value * 100) / 100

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

const centroids: Record<string, number[]> = centroidData
const nearest = new Map<string, string | null>()

/**
 * The ZIP code area whose internal point is nearest a spot, of those on the map: what says
 * which state, district and town an event's venue is in. Null for a spot over 100 miles from
 * any (abroad). Kept per spot: an event is asked again with every page.
 */
export function nearestZip(lat: number, lon: number): string | null {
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

// --- What a path below /map selects (merged spec 2.6) ---

/**
 * What the map shows: an area (the US, a state, a district) or a point (the viewer's own ZIP
 * code, a place, a local group, an in-person event). Each has its own path, so that Back and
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

// --- Views (merged spec 2.3) ---

/** The whole US: the frame. */
export const US_VIEW: ViewBox = { x: 0, y: 0, width: FRAME.width, height: FRAME.height }

/**
 * The view that shows a shape whole: its bounds with a margin around them (`margin` of the
 * longer side, on each side), widened or heightened to the frame's proportions, so that every
 * view fills the same rectangle and one glides into the next.
 */
export function viewOf([x0, y0, x1, y1]: Box, margin = 0.08): ViewBox {
  const pad = margin * Math.max(x1 - x0, y1 - y0)
  const [width, height] = [x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
  const scale = Math.max(width / FRAME.width, height / FRAME.height)
  const [w, h] = [FRAME.width * scale, FRAME.height * scale]
  return {
    x: round((x0 + x1) / 2 - w / 2),
    y: round((y0 + y1) / 2 - h / 2),
    width: round(w),
    height: round(h),
  }
}

/** How much larger than in the whole US a view shows things: 1 for the US. */
export function zoomOf(view: ViewBox): number {
  return FRAME.width / view.width
}

/** Whether a shape's bounds reach into a view: what a zoomed view has to draw at all. */
export function inView([x0, y0, x1, y1]: Box, view: ViewBox): boolean {
  return x1 >= view.x && x0 <= view.x + view.width && y1 >= view.y && y0 <= view.y + view.height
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

// --- Sizes (merged spec 2.2, 4.5, 7.1) ---

/**
 * A dot's radius, in units of the whole US's view (divide by `zoomOf` in a zoomed one, so that
 * it stays as large on the screen): its area is proportional to its count. The largest dot of
 * the map (`largest`, the highest count of any place) is at most 20 across its radius, a dot
 * of one person at most 3; none is under 1.5, so that it can be seen and hit.
 */
export function dotRadius(count: number, largest: number): number {
  const one = Math.min(3, 20 / Math.sqrt(Math.max(1, largest)))
  return round(Math.max(1.5, one * Math.sqrt(count)))
}

/**
 * PROTOTYPE: the steps of the shading that the page's switch shows in the dots' place (merged
 * spec 7.1): the lowest count of each, from "none" up.
 */
export const SHADES = [0, 1, 3, 10, 30, 100] as const

/** PROTOTYPE: the step a count is shaded in: 0 for none, up to 5 for 100 and more. */
export function shadeOf(count: number): number {
  return SHADES.findLastIndex((least) => count >= least)
}

/**
 * Someone's miles from a point that is not the viewer's own ZIP code, as the page says them
 * (merged spec 4.5): in steps of 5, never under 5, so that nobody reads another's ZIP code
 * off the distances to a few points.
 */
export function roundedMiles(miles: number): number {
  return Math.max(5, Math.round(miles / 5) * 5)
}
