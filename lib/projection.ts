// The map's projection (the vault's task "add a events and groups map", Spec, The map, 1): Albers
// USA, the lower 48 states with Alaska and Hawaii as insets below them, no territories. It is
// d3's `geoAlbersUsa` at scale 1300 in a frame of 975 by 610, written out: three equal-area
// conic projections of the sphere. `npm run generate-map` projects the boundaries with it ahead
// of time (lib/map/), and the server projects with it what it places at request time: a place,
// an event's venue, the viewer's own ZIP code and the ring around it. No library, here or in
// the browser.

/** The frame the whole US is drawn in, and every position of the map is in its units. */
export const FRAME = { width: 975, height: 610 } as const

/** A position of the map, in the frame's units: x to the right, y down. */
export type Point = [x: number, y: number]

/** Which of the three projections a spot is drawn with: Alaska and Hawaii are insets. */
export type Inset = 'lower48' | 'alaska' | 'hawaii'

const radians = (degrees: number) => (degrees * Math.PI) / 180
const degrees = (value: number) => (value * 180) / Math.PI

/**
 * An equal-area conic projection as d3 builds one: its two standard parallels, the meridian it
 * turns to the middle, the spot (relative to that meridian) that lands on `at`, and its scale.
 */
function conic(
  parallels: [number, number],
  meridian: number,
  center: [number, number],
  scale: number,
  at: Point,
): (lat: number, lon: number) => Point {
  const sine = Math.sin(radians(parallels[0]))
  const n = (sine + Math.sin(radians(parallels[1]))) / 2
  const c = 1 + sine * (2 * n - sine)
  const r0 = Math.sqrt(c) / n
  const raw = (lambda: number, phi: number): Point => {
    const r = Math.sqrt(c - 2 * n * Math.sin(phi)) / n
    return [r * Math.sin(lambda * n), r0 - r * Math.cos(lambda * n)]
  }
  const [cx, cy] = raw(radians(center[0]), radians(center[1]))
  return (lat, lon) => {
    // Degrees east of the meridian, between -180 and 180: the Aleutians cross the date line.
    const east = ((((lon - meridian) % 360) + 540) % 360) - 180
    const [x, y] = raw(radians(east), radians(lat))
    return [at[0] + scale * (x - cx), at[1] - scale * (y - cy)]
  }
}

const SCALE = 1300
const [X, Y] = [FRAME.width / 2, FRAME.height / 2]

const PROJECTIONS: Record<Inset, (lat: number, lon: number) => Point> = {
  lower48: conic([29.5, 45.5], -96, [-0.6, 38.7], SCALE, [X, Y]),
  // Alaska at 0.35 of the scale, below the Southwest; Hawaii at full scale, right of it.
  alaska: conic([55, 65], -154, [-2, 58.5], SCALE * 0.35, [X - 0.307 * SCALE, Y + 0.201 * SCALE]),
  hawaii: conic([8, 18], -157, [-3, 19.9], SCALE, [X - 0.205 * SCALE, Y + 0.212 * SCALE]),
}

/**
 * The inset a spot of the US belongs to, from where it lies: nothing of the lower 48 is north
 * of 50°, and nothing but Hawaii south of 25° and west of 140° W.
 */
export function insetOf(lat: number, lon: number): Inset {
  if (lat > 50) return 'alaska'
  return lat < 25 && lon < -140 ? 'hawaii' : 'lower48'
}

/** The inset a state is drawn in: Alaska's and Hawaii's are their own. */
export function insetOfState(state: string): Inset {
  return state === 'AK' ? 'alaska' : state === 'HI' ? 'hawaii' : 'lower48'
}

/**
 * Where a spot of the US lies on the map. `inset` keeps a shape in one inset where its points
 * alone would not say which: a ring around a spot is drawn with the spot's own.
 */
export function project(lat: number, lon: number, inset: Inset = insetOf(lat, lon)): Point {
  return PROJECTIONS[inset](lat, lon)
}

/** The same radius as lib/zip.ts measures miles with. */
const EARTH_RADIUS_MI = 3958.8

/**
 * The ring of all spots `miles` away from a spot, as the crow flies, as the map draws it: 72
 * points around it, each projected, so that it is as large as the map is there (an inset has
 * its own scale, and the map is not true to scale everywhere).
 */
export function ringAround(lat: number, lon: number, miles: number): Point[] {
  const inset = insetOf(lat, lon)
  const [phi, far] = [radians(lat), miles / EARTH_RADIUS_MI]
  return Array.from({ length: 72 }, (_, step) => {
    const bearing = radians(step * 5)
    const phi2 = Math.asin(
      Math.sin(phi) * Math.cos(far) + Math.cos(phi) * Math.sin(far) * Math.cos(bearing),
    )
    const east = Math.atan2(
      Math.sin(bearing) * Math.sin(far) * Math.cos(phi),
      Math.cos(far) - Math.sin(phi) * Math.sin(phi2),
    )
    return project(degrees(phi2), lon + degrees(east), inset)
  })
}
