import centroidData from './zip-centroids.json'
import data from './zip3-states.json'
import townData from './zip-towns.json'

const prefixes: Record<string, string> = data.prefixes
const zips: Record<string, string> = data.zips
// Latitude and longitude of each ZIP code area's internal point (the Census Bureau's).
const centroids: Record<string, number[]> = centroidData
// The town each ZIP code area is known by (scripts/generate-zip-towns.ts).
const towns: Record<string, string> = townData

/** A US ZIP code as the hub stores it: five digits. */
export function isZip(value: string): boolean {
  return /^\d{5}$/.test(value)
}

/** The two-letter state (or DC, PR, …) a ZIP code lies in; null where the Census lists none. */
export function stateOfZip(zip: string): string | null {
  return zips[zip] ?? prefixes[zip.slice(0, 3)] ?? null
}

// prettier-ignore
const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', DC: 'Washington, DC', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas',
  KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts',
  MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico',
  NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
  SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', AS: 'American Samoa',
  GU: 'Guam', MP: 'Northern Mariana Islands', PR: 'Puerto Rico', VI: 'U.S. Virgin Islands',
}

/** A state's name from its two-letter code, as `stateOfZip` gives it. */
export function stateName(state: string): string {
  return STATE_NAMES[state] ?? state
}

/** Whether a value is the two-letter code of a state (or DC, PR, …) the hub knows. */
export function isState(value: string): boolean {
  return Object.hasOwn(STATE_NAMES, value)
}

/** Every state's code and name, by name: what a form offers to pick from. */
export const STATES_BY_NAME = Object.entries(STATE_NAMES).sort(([, a], [, b]) => a.localeCompare(b))

/** The town a ZIP code area is known by, "Asheville"; null where it has none. */
export function townOfZip(zip: string): string | null {
  return towns[zip] ?? null
}

/**
 * Where someone lives, as the map and a profile say it (Spec 16): the town of their ZIP code and
 * its state, "Asheville, NC"; the state alone where the ZIP code has no town (the country
 * between towns, a post office's boxes); null without either.
 */
export function placeOf({ zip, state }: { zip: string | null; state: string | null }) {
  const town = zip ? townOfZip(zip) : null
  if (town) return state ? `${town}, ${state}` : town
  return state ? stateName(state) : null
}

// A ZIP code without an area of its own (a post office's boxes, one large building) stands
// where the areas that share its first three digits do, on average.
let regions: Map<string, number[]> | undefined

function regionOf(prefix: string): number[] | null {
  if (!regions) {
    const sums = new Map<string, number[]>()
    for (const [zip, [lat, lon]] of Object.entries(centroids)) {
      const sum = sums.get(zip.slice(0, 3)) ?? [0, 0, 0]
      sums.set(zip.slice(0, 3), [sum[0] + lat, sum[1] + lon, sum[2] + 1])
    }
    regions = new Map([...sums].map(([key, [lat, lon, n]]) => [key, [lat / n, lon / n]]))
  }
  return regions.get(prefix) ?? null
}

const EARTH_RADIUS_MI = 3958.8
const radians = (degrees: number) => (degrees * Math.PI) / 180

/**
 * The ZIP code of `state` whose area's middle lies nearest a point (latitude, longitude): where
 * a new local group stands, at its town's point (lib/places.ts; the project ",create hub v2",
 * Spec 14.8, since 2026-11-29). Null for a code that no ZIP code area has.
 */
export function nearestZip([lat, lon]: readonly number[], state: string): string | null {
  // Over a few miles the earth is flat enough: a degree of longitude is shorter by the cosine.
  const across = Math.cos(radians(lat))
  let nearest: string | null = null
  let least = Infinity
  for (const [zip, [zipLat, zipLon]] of Object.entries(centroids)) {
    const distance = (zipLat - lat) ** 2 + ((zipLon - lon) * across) ** 2
    if (distance < least && stateOfZip(zip) === state) {
      nearest = zip
      least = distance
    }
  }
  return nearest
}

/**
 * Where a ZIP code lies, as latitude and longitude: the internal point of its area, or of one
 * without an area of its own the middle of its region; null in no region the Census knows.
 */
export function pointOfZip(zip: string): [lat: number, lon: number] | null {
  const point = centroids[zip] ?? regionOf(zip.slice(0, 3))
  return point ? [point[0], point[1]] : null
}

/** Miles between two spots, each a latitude and a longitude, as the crow flies. */
export function milesApart(a: readonly number[], b: readonly number[]): number {
  const [latA, latB] = [radians(a[0]), radians(b[0])]
  const half =
    Math.sin((latB - latA) / 2) ** 2 +
    Math.cos(latA) * Math.cos(latB) * Math.sin(radians(b[1] - a[1]) / 2) ** 2
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.sqrt(half))
}

/**
 * Miles between two ZIP codes as the crow flies, from the middle of one area to the middle of
 * the other (Spec 9); null if either is in no region the Census knows.
 */
export function milesBetween(zipA: string, zipB: string): number | null {
  const [a, b] = [pointOfZip(zipA), pointOfZip(zipB)]
  return a && b ? milesApart(a, b) : null
}

/**
 * How far a person lives from a point (a latitude and a longitude), as every page says it (the
 * vault's task "add a events and groups map", Spec, Access and privacy, 4): from the middle of
 * their ZIP code area, in steps of 5 miles and never under 5, from the reader's own ZIP code as
 * from any other point. To the mile, three changes of one's own ZIP code would pin another
 * member's. A list of people is ordered by these miles, so that its order tells no more. Null
 * where either is not known.
 */
export function personMiles(from: readonly number[] | null, zip: string | null): number | null {
  const point = zip ? pointOfZip(zip) : null
  return from && point ? Math.max(5, Math.round(milesApart(from, point) / 5) * 5) : null
}
